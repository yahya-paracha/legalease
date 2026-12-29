import { AccessToken } from "livekit-server-sdk";
import { createAdminClient, createClient } from "@/lib/db/server";

export type ConsultationStatus =
  | "pending"
  | "waiting_for_participants"
  | "in_progress"
  | "reconnecting"
  | "awaiting_confirmation"
  | "mutually_confirmed"
  | "disputed"
  | "completed"
  | "cancelled";

export type PresenceEventType =
  | "participant_joined"
  | "participant_left"
  | "both_connected"
  | "participant_disconnected"
  | "participant_reconnected"
  | "consultation_ended"
  | "room_started"
  | "room_finished";

export interface ConsultationPresenceEventInput {
  id?: string;
  consultation_id: string;
  user_id: string | null;
  participant_role?: "citizen" | "lawyer" | "system" | null;
  event_type: PresenceEventType;
  occurred_at: string; // ISO 8601 server/provider timestamp
  provider_event_id: string;
  raw_payload?: Record<string, unknown>;
}

export interface ComputedSegment {
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
}

export interface ComputedParticipantState {
  user_id: string;
  role: "citizen" | "lawyer";
  first_joined_at: string | null;
  last_joined_at: string | null;
  last_left_at: string | null;
  is_connected: boolean;
  total_connected_seconds: number;
}

export interface ComputedTimelineResult {
  status: ConsultationStatus;
  started_at: string | null;
  ended_at: string | null;
  total_duration_seconds: number;
  live_duration_seconds: number;
  is_timer_running: boolean;
  segments: ComputedSegment[];
  citizen: ComputedParticipantState;
  lawyer: ComputedParticipantState;
  derived_milestones: Array<{
    event_type: PresenceEventType;
    occurred_at: string;
    user_id: string | null;
    role: "citizen" | "lawyer" | "system";
    description: string;
  }>;
}

function normalizeLiveKitUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^wss?:\/\//i.test(trimmed)) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed.replace(/^https:\/\//i, "wss://");
  if (/^http:\/\//i.test(trimmed)) return trimmed.replace(/^http:\/\//i, "ws://");
  return `wss://${trimmed}`;
}

export async function getLiveKitConfig() {
  const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
  let rawUrl = (
    process.env.LIVEKIT_URL ||
    process.env.NEXT_PUBLIC_LIVEKIT_URL ||
    ""
  ).trim();

  if (!rawUrl) {
    try {
      const db = await getDbClient();
      if (db) {
        const { data } = await db
          .from("platform_settings")
          .select("value")
          .eq("key", "livekit_url")
          .maybeSingle();
        if (data?.value && typeof data.value === "string") {
          rawUrl = data.value.trim();
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  const serverUrl = normalizeLiveKitUrl(rawUrl || "wss://livekit.legaleasehelp.cloud");

  if (!apiKey || !apiSecret) {
    throw new Error(
      "LiveKit credentials are not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET in your environment."
    );
  }

  return { apiKey, apiSecret, serverUrl };
}

export async function createLiveKitParticipantToken(params: {
  roomName: string;
  participantIdentity: string;
  participantName: string;
  role: "citizen" | "lawyer";
  appointmentId: string;
  consultationId: string;
  isModerator: boolean;
}): Promise<{ token: string; serverUrl: string }> {
  const { apiKey, apiSecret, serverUrl } = await getLiveKitConfig();

  const at = new AccessToken(apiKey, apiSecret, {
    identity: params.participantIdentity,
    name: params.participantName,
    metadata: JSON.stringify({
      role: params.role,
      appointmentId: params.appointmentId,
      consultationId: params.consultationId,
      isModerator: params.isModerator,
    }),
    ttl: "4h",
  });

  at.addGrant({
    room: params.roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: params.isModerator,
  });

  const token = await at.toJwt();
  return { token, serverUrl };
}

export function buildRoomNameForAppointment(appointmentId: string): string {
  const sanitizedId = appointmentId.replace(/[^a-zA-Z0-9]/g, "");
  return `LegalEase-${sanitizedId}`;
}

/**
 * Pure, deterministic, server-authoritative consultation duration & state calculator.
 *
 * Rules enforced:
 * 1. Official consultation timer starts ONLY when BOTH citizen and lawyer are connected.
 * 2. If either participant disconnects, the active overlapping segment is closed and
 *    the timer pauses while status transitions to `reconnecting`.
 * 3. When both participants are connected again, a new overlapping segment starts and
 *    status transitions back to `in_progress`.
 * 4. Waiting time (when only 1 participant is in the room) and disconnected intervals
 *    never count toward `total_duration_seconds`.
 * 5. Handles duplicate `provider_event_id`s, out-of-order events, and delayed webhook deliveries
 *    by deduplicating and sorting all events by trusted `occurred_at` timestamps.
 */
export function computeConsultationTimeline(params: {
  citizenId: string;
  lawyerId: string;
  events: ConsultationPresenceEventInput[];
  lawyerConfirmedAt?: string | null;
  citizenConfirmedAt?: string | null;
  lawyerDisputedAt?: string | null;
  citizenDisputedAt?: string | null;
  isCancelled?: boolean;
  asOfIso?: string;
}): ComputedTimelineResult {
  const {
    citizenId,
    lawyerId,
    events,
    lawyerConfirmedAt,
    citizenConfirmedAt,
    lawyerDisputedAt,
    citizenDisputedAt,
    isCancelled,
    asOfIso,
  } = params;

  // 1. Deduplicate by provider_event_id and filter out purely derived marker events if re-fed
  const seenIds = new Set<string>();
  const rawEvents: ConsultationPresenceEventInput[] = [];
  for (const ev of events) {
    if (!ev.provider_event_id) continue;
    if (seenIds.has(ev.provider_event_id)) continue;
    seenIds.add(ev.provider_event_id);
    if (ev.event_type === "both_connected") continue;
    rawEvents.push(ev);
  }

  // Priority order for events at the exact same millisecond
  const typePriority: Record<PresenceEventType, number> = {
    room_started: 1,
    participant_joined: 2,
    participant_reconnected: 3,
    both_connected: 4,
    participant_left: 5,
    participant_disconnected: 6,
    consultation_ended: 7,
    room_finished: 8,
  };

  rawEvents.sort((a, b) => {
    const tA = new Date(a.occurred_at).getTime();
    const tB = new Date(b.occurred_at).getTime();
    if (tA !== tB) return tA - tB;
    return (typePriority[a.event_type] || 99) - (typePriority[b.event_type] || 99);
  });

  let citizenConnected = false;
  let citizenConnectedSince: number | null = null;
  let citizenFirstJoined: number | null = null;
  let citizenLastJoined: number | null = null;
  let citizenLastLeft: number | null = null;
  let citizenTotalSeconds = 0;

  let lawyerConnected = false;
  let lawyerConnectedSince: number | null = null;
  let lawyerFirstJoined: number | null = null;
  let lawyerLastJoined: number | null = null;
  let lawyerLastLeft: number | null = null;
  let lawyerTotalSeconds = 0;

  let activeOverlapStart: number | null = null;
  let firstOverlapStart: number | null = null;
  let sessionEndedAt: number | null = null;
  let everBothConnected = false;

  const segments: ComputedSegment[] = [];
  const derivedMilestones: ComputedTimelineResult["derived_milestones"] = [];

  const resolveRole = (ev: ConsultationPresenceEventInput): "citizen" | "lawyer" | "system" => {
    if (ev.user_id === citizenId || ev.participant_role === "citizen") return "citizen";
    if (ev.user_id === lawyerId || ev.participant_role === "lawyer") return "lawyer";
    return "system";
  };

  for (const ev of rawEvents) {
    const t = new Date(ev.occurred_at).getTime();
    if (Number.isNaN(t)) continue;

    // If the consultation was already explicitly ended before this event, ignore subsequent join attempts
    // unless a new reconnect happens before a room_finished (Wait: once consultation_ended or room_finished happens, session is closed)
    if (sessionEndedAt !== null && t >= sessionEndedAt) {
      continue;
    }

    const role = resolveRole(ev);

    if (ev.event_type === "participant_joined" || ev.event_type === "participant_reconnected") {
      if (role === "citizen") {
        const isReconnect = citizenFirstJoined !== null;
        if (citizenFirstJoined === null) citizenFirstJoined = t;
        citizenLastJoined = t;
        if (!citizenConnected) {
          citizenConnected = true;
          citizenConnectedSince = t;
          derivedMilestones.push({
            event_type: isReconnect ? "participant_reconnected" : "participant_joined",
            occurred_at: new Date(t).toISOString(),
            user_id: citizenId,
            role: "citizen",
            description: isReconnect ? "Citizen reconnected to room" : "Citizen joined room",
          });
        }
      } else if (role === "lawyer") {
        const isReconnect = lawyerFirstJoined !== null;
        if (lawyerFirstJoined === null) lawyerFirstJoined = t;
        lawyerLastJoined = t;
        if (!lawyerConnected) {
          lawyerConnected = true;
          lawyerConnectedSince = t;
          derivedMilestones.push({
            event_type: isReconnect ? "participant_reconnected" : "participant_joined",
            occurred_at: new Date(t).toISOString(),
            user_id: lawyerId,
            role: "lawyer",
            description: isReconnect ? "Lawyer reconnected to room" : "Lawyer joined room",
          });
        }
      }

      // Check if BOTH participants are now connected simultaneously
      if (citizenConnected && lawyerConnected && activeOverlapStart === null) {
        activeOverlapStart = t;
        if (firstOverlapStart === null) {
          firstOverlapStart = t;
        }
        everBothConnected = true;
        derivedMilestones.push({
          event_type: "both_connected",
          occurred_at: new Date(t).toISOString(),
          user_id: null,
          role: "system",
          description: "Both participants connected — official consultation timer running",
        });
      }
    } else if (
      ev.event_type === "participant_left" ||
      ev.event_type === "participant_disconnected"
    ) {
      // If both were connected, close the active overlapping segment first
      if (
        activeOverlapStart !== null &&
        ((role === "citizen" && citizenConnected) || (role === "lawyer" && lawyerConnected))
      ) {
        const dur = Math.max(0, Math.floor((t - activeOverlapStart) / 1000));
        segments.push({
          started_at: new Date(activeOverlapStart).toISOString(),
          ended_at: new Date(t).toISOString(),
          duration_seconds: dur,
        });
        activeOverlapStart = null;
      }

      if (role === "citizen" && citizenConnected) {
        if (citizenConnectedSince !== null) {
          citizenTotalSeconds += Math.max(0, Math.floor((t - citizenConnectedSince) / 1000));
        }
        citizenConnected = false;
        citizenConnectedSince = null;
        citizenLastLeft = t;
        derivedMilestones.push({
          event_type: "participant_disconnected",
          occurred_at: new Date(t).toISOString(),
          user_id: citizenId,
          role: "citizen",
          description: "Citizen disconnected — official timer paused",
        });
      } else if (role === "lawyer" && lawyerConnected) {
        if (lawyerConnectedSince !== null) {
          lawyerTotalSeconds += Math.max(0, Math.floor((t - lawyerConnectedSince) / 1000));
        }
        lawyerConnected = false;
        lawyerConnectedSince = null;
        lawyerLastLeft = t;
        derivedMilestones.push({
          event_type: "participant_disconnected",
          occurred_at: new Date(t).toISOString(),
          user_id: lawyerId,
          role: "lawyer",
          description: "Lawyer disconnected — official timer paused",
        });
      }
    } else if (ev.event_type === "consultation_ended" || ev.event_type === "room_finished") {
      if (activeOverlapStart !== null) {
        const dur = Math.max(0, Math.floor((t - activeOverlapStart) / 1000));
        segments.push({
          started_at: new Date(activeOverlapStart).toISOString(),
          ended_at: new Date(t).toISOString(),
          duration_seconds: dur,
        });
        activeOverlapStart = null;
      }

      if (citizenConnected && citizenConnectedSince !== null) {
        citizenTotalSeconds += Math.max(0, Math.floor((t - citizenConnectedSince) / 1000));
        citizenConnected = false;
        citizenConnectedSince = null;
        citizenLastLeft = t;
      }

      if (lawyerConnected && lawyerConnectedSince !== null) {
        lawyerTotalSeconds += Math.max(0, Math.floor((t - lawyerConnectedSince) / 1000));
        lawyerConnected = false;
        lawyerConnectedSince = null;
        lawyerLastLeft = t;
      }

      sessionEndedAt = t;
      derivedMilestones.push({
        event_type: ev.event_type,
        occurred_at: new Date(t).toISOString(),
        user_id: ev.user_id,
        role,
        description:
          ev.event_type === "room_finished"
            ? "LiveKit room finished"
            : `Consultation ended${role !== "system" ? ` by ${role}` : ""}`,
      });
    }
  }

  const closedSegmentsSeconds = segments.reduce((acc, s) => acc + s.duration_seconds, 0);

  const asOfMs = asOfIso ? new Date(asOfIso).getTime() : Date.now();
  let liveOverlapSeconds = 0;

  if (activeOverlapStart !== null && sessionEndedAt === null) {
    liveOverlapSeconds = Math.max(0, Math.floor((asOfMs - activeOverlapStart) / 1000));
  }

  // Include active segment in segments list with ended_at: null
  const allSegments: ComputedSegment[] = [...segments];
  if (activeOverlapStart !== null && sessionEndedAt === null) {
    allSegments.push({
      started_at: new Date(activeOverlapStart).toISOString(),
      ended_at: null,
      duration_seconds: liveOverlapSeconds,
    });
  }

  // Include live connected time for currently connected participants
  const liveCitizenTotal =
    citizenTotalSeconds +
    (citizenConnected && citizenConnectedSince !== null && sessionEndedAt === null
      ? Math.max(0, Math.floor((asOfMs - citizenConnectedSince) / 1000))
      : 0);

  const liveLawyerTotal =
    lawyerTotalSeconds +
    (lawyerConnected && lawyerConnectedSince !== null && sessionEndedAt === null
      ? Math.max(0, Math.floor((asOfMs - lawyerConnectedSince) / 1000))
      : 0);

  // Determine authoritative consultation status
  let status: ConsultationStatus = "pending";

  if (isCancelled) {
    status = "cancelled";
  } else if (lawyerDisputedAt || citizenDisputedAt) {
    status = "disputed";
  } else if (lawyerConfirmedAt && citizenConfirmedAt) {
    status = "mutually_confirmed";
  } else if (sessionEndedAt !== null) {
    status = "awaiting_confirmation";
  } else if (citizenConnected && lawyerConnected) {
    status = "in_progress";
  } else if (everBothConnected && (!citizenConnected || !lawyerConnected)) {
    status = "reconnecting";
  } else if (
    citizenConnected ||
    lawyerConnected ||
    citizenFirstJoined !== null ||
    lawyerFirstJoined !== null
  ) {
    status = "waiting_for_participants";
  } else {
    status = "pending";
  }

  return {
    status,
    started_at: firstOverlapStart !== null ? new Date(firstOverlapStart).toISOString() : null,
    ended_at: sessionEndedAt !== null ? new Date(sessionEndedAt).toISOString() : null,
    total_duration_seconds: closedSegmentsSeconds,
    live_duration_seconds: closedSegmentsSeconds + liveOverlapSeconds,
    is_timer_running: citizenConnected && lawyerConnected && sessionEndedAt === null,
    segments: allSegments,
    citizen: {
      user_id: citizenId,
      role: "citizen",
      first_joined_at:
        citizenFirstJoined !== null ? new Date(citizenFirstJoined).toISOString() : null,
      last_joined_at:
        citizenLastJoined !== null ? new Date(citizenLastJoined).toISOString() : null,
      last_left_at: citizenLastLeft !== null ? new Date(citizenLastLeft).toISOString() : null,
      is_connected: citizenConnected,
      total_connected_seconds: liveCitizenTotal,
    },
    lawyer: {
      user_id: lawyerId,
      role: "lawyer",
      first_joined_at:
        lawyerFirstJoined !== null ? new Date(lawyerFirstJoined).toISOString() : null,
      last_joined_at:
        lawyerLastJoined !== null ? new Date(lawyerLastJoined).toISOString() : null,
      last_left_at: lawyerLastLeft !== null ? new Date(lawyerLastLeft).toISOString() : null,
      is_connected: lawyerConnected,
      total_connected_seconds: liveLawyerTotal,
    },
    derived_milestones: derivedMilestones,
  };
}

export async function getDbClient() {
  return createAdminClient() ?? (await createClient());
}

/**
 * Ensures a `consultation_sessions` record and two `consultation_participants` rows
 * exist for a validated video appointment.
 */
export async function ensureConsultationSessionForAppointment(appointment: {
  id: string;
  citizen_id: string;
  lawyer_id: string;
  duration_minutes?: number | null;
}) {
  const supabase = await getDbClient();
  if (!supabase) throw new Error("Database client unavailable");

  const roomName = buildRoomNameForAppointment(appointment.id);
  const bookedMinutes = appointment.duration_minutes || 60;

  let { data: session } = await supabase
    .from("consultation_sessions")
    .select("*")
    .eq("appointment_id", appointment.id)
    .maybeSingle();

  if (!session) {
    const { data: inserted, error: insertErr } = await supabase
      .from("consultation_sessions")
      .insert({
        appointment_id: appointment.id,
        room_name: roomName,
        booked_duration_minutes: bookedMinutes,
        status: "pending",
        total_duration_seconds: 0,
        actual_duration_seconds: 0,
      })
      .select("*")
      .maybeSingle();

    if (insertErr) {
      // Re-fetch in case of concurrent creation
      const { data: refetched } = await supabase
        .from("consultation_sessions")
        .select("*")
        .eq("appointment_id", appointment.id)
        .maybeSingle();
      session = refetched;
    } else {
      session = inserted;
    }
  } else if (!session.room_name) {
    const { data: updated } = await supabase
      .from("consultation_sessions")
      .update({ room_name: roomName })
      .eq("id", session.id)
      .select("*")
      .maybeSingle();
    if (updated) session = updated;
  }

  if (!session) {
    throw new Error("Failed to initialize consultation session");
  }

  // Also keep video_consultations synced for backward compatibility
  await supabase.from("video_consultations").upsert(
    {
      appointment_id: appointment.id,
      room_name: session.room_name || roomName,
    },
    { onConflict: "appointment_id", ignoreDuplicates: true }
  );

  // Ensure both citizen and lawyer rows exist in consultation_participants
  await supabase.from("consultation_participants").upsert(
    [
      {
        consultation_id: session.id,
        user_id: appointment.citizen_id,
        role: "citizen",
      },
      {
        consultation_id: session.id,
        user_id: appointment.lawyer_id,
        role: "lawyer",
      },
    ],
    { onConflict: "consultation_id,user_id", ignoreDuplicates: true }
  );

  return session;
}

/**
 * Resolves a consultation session by either `consultation_sessions.id`,
 * `consultation_sessions.appointment_id`, or `consultation_sessions.room_name`.
 */
export async function findConsultationSession(identifier: string) {
  const supabase = await getDbClient();
  if (!supabase) return null;

  // Check if identifier is a room name (case-insensitive to match LegalEase-<id> and legacy lowercase)
  if (identifier.toLowerCase().startsWith("legalease-")) {
    const { data: byRoom } = await supabase
      .from("consultation_sessions")
      .select("*, appointment:appointments!consultation_sessions_appointment_id_fkey(*)")
      .eq("room_name", identifier)
      .maybeSingle();
    if (byRoom) return byRoom;

    const extractedApptId = identifier.replace(/^legalease-consultation-/, "");
    if (extractedApptId && extractedApptId !== identifier) {
      const { data: byAppt } = await supabase
        .from("consultation_sessions")
        .select("*, appointment:appointments!consultation_sessions_appointment_id_fkey(*)")
        .eq("appointment_id", extractedApptId)
        .maybeSingle();
      if (byAppt) return byAppt;
    }
    return null;
  }

  // Try by consultation_sessions.id first
  const { data: byId } = await supabase
    .from("consultation_sessions")
    .select("*, appointment:appointments!consultation_sessions_appointment_id_fkey(*)")
    .eq("id", identifier)
    .maybeSingle();

  if (byId) return byId;

  // Fallback: try by appointment_id
  const { data: byApptId } = await supabase
    .from("consultation_sessions")
    .select("*, appointment:appointments!consultation_sessions_appointment_id_fkey(*)")
    .eq("appointment_id", identifier)
    .maybeSingle();

  if (byApptId) return byApptId;

  // If appointment exists but consultation_session hasn't been created yet, create it
  const { data: appt } = await supabase
    .from("appointments")
    .select("*")
    .eq("id", identifier)
    .maybeSingle();

  if (appt) {
    await ensureConsultationSessionForAppointment(appt);
    const { data: created } = await supabase
      .from("consultation_sessions")
      .select("*, appointment:appointments!consultation_sessions_appointment_id_fkey(*)")
      .eq("appointment_id", identifier)
      .maybeSingle();
    return created;
  }

  return null;
}

/**
 * Idempotently records a presence event (from LiveKit webhook or server action)
 * and recomputes the consultation's overlapping intervals, duration, and participant states.
 */
export async function recordPresenceEventAndRecompute(
  event: ConsultationPresenceEventInput
): Promise<{
  duplicate: boolean;
  timeline: ComputedTimelineResult;
}> {
  const supabase = await getDbClient();
  if (!supabase) throw new Error("Database client unavailable");

  // 1. Check if provider_event_id already exists (idempotency guard)
  const { data: existingEvent } = await supabase
    .from("consultation_presence_events")
    .select("id")
    .eq("provider_event_id", event.provider_event_id)
    .maybeSingle();

  let duplicate = false;
  if (existingEvent) {
    duplicate = true;
  } else {
    const { error: insertErr } = await supabase.from("consultation_presence_events").insert({
      consultation_id: event.consultation_id,
      user_id: event.user_id,
      participant_role: event.participant_role || "system",
      event_type: event.event_type,
      occurred_at: event.occurred_at,
      provider_event_id: event.provider_event_id,
      raw_payload: event.raw_payload || {},
    });

    if (insertErr && insertErr.code === "23505") {
      // Unique constraint violation -> duplicate webhook delivery
      duplicate = true;
    } else if (insertErr) {
      throw new Error(`Failed to store presence event: ${insertErr.message}`);
    }
  }

  const timeline = await recomputeAndPersistConsultationState(event.consultation_id);

  return { duplicate, timeline };
}

/**
 * Fetches all presence events for a consultation, runs `computeConsultationTimeline`,
 * and persists the updated `consultation_sessions`, `consultation_participants`, and `consultation_segments`.
 */
export async function recomputeAndPersistConsultationState(
  consultationId: string
): Promise<ComputedTimelineResult> {
  const supabase = await getDbClient();
  if (!supabase) throw new Error("Database client unavailable");

  const { data: session, error: sessErr } = await supabase
    .from("consultation_sessions")
    .select("*, appointment:appointments!consultation_sessions_appointment_id_fkey(*)")
    .eq("id", consultationId)
    .single();

  if (sessErr || !session) {
    throw new Error("Consultation session not found");
  }

  const appt = Array.isArray(session.appointment)
    ? session.appointment[0]
    : session.appointment;

  if (!appt) {
    throw new Error("Associated appointment not found for consultation session");
  }

  const { data: allEvents } = await supabase
    .from("consultation_presence_events")
    .select("*")
    .eq("consultation_id", consultationId)
    .order("occurred_at", { ascending: true });

  const timeline = computeConsultationTimeline({
    citizenId: appt.citizen_id,
    lawyerId: appt.lawyer_id,
    events: (allEvents || []) as ConsultationPresenceEventInput[],
    lawyerConfirmedAt: session.lawyer_confirmed_at,
    citizenConfirmedAt: session.citizen_confirmed_at,
    lawyerDisputedAt: session.lawyer_disputed_at,
    citizenDisputedAt: session.citizen_disputed_at,
    isCancelled: appt.status === "cancelled" || session.status === "cancelled",
  });

  // Persist updated consultation_sessions
  const storedDuration =
    timeline.ended_at !== null
      ? timeline.total_duration_seconds
      : timeline.live_duration_seconds;

  await supabase
    .from("consultation_sessions")
    .update({
      status: timeline.status,
      started_at: timeline.started_at,
      ended_at: timeline.ended_at,
      total_duration_seconds: storedDuration,
      actual_duration_seconds: storedDuration,
      session_started_at: timeline.started_at || session.session_started_at,
      session_ended_at: timeline.ended_at || session.session_ended_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", consultationId);

  // Persist updated consultation_participants
  await supabase.from("consultation_participants").upsert(
    [
      {
        consultation_id: consultationId,
        user_id: appt.citizen_id,
        role: "citizen",
        first_joined_at: timeline.citizen.first_joined_at,
        last_joined_at: timeline.citizen.last_joined_at,
        last_left_at: timeline.citizen.last_left_at,
        is_connected: timeline.citizen.is_connected,
        total_connected_seconds: timeline.citizen.total_connected_seconds,
      },
      {
        consultation_id: consultationId,
        user_id: appt.lawyer_id,
        role: "lawyer",
        first_joined_at: timeline.lawyer.first_joined_at,
        last_joined_at: timeline.lawyer.last_joined_at,
        last_left_at: timeline.lawyer.last_left_at,
        is_connected: timeline.lawyer.is_connected,
        total_connected_seconds: timeline.lawyer.total_connected_seconds,
      },
    ],
    { onConflict: "consultation_id,user_id" }
  );

  // Replace consultation_segments with authoritative recomputed segments
  await supabase
    .from("consultation_segments")
    .delete()
    .eq("consultation_id", consultationId);

  if (timeline.segments.length > 0) {
    await supabase.from("consultation_segments").insert(
      timeline.segments.map((seg) => ({
        consultation_id: consultationId,
        started_at: seg.started_at,
        ended_at: seg.ended_at,
        duration_seconds: seg.duration_seconds,
      }))
    );
  }

  // Sync legacy video_consultations row
  await supabase
    .from("video_consultations")
    .update({
      citizen_joined_at: timeline.citizen.first_joined_at,
      lawyer_joined_at: timeline.lawyer.first_joined_at,
      ended_at: timeline.ended_at,
      duration_seconds: storedDuration,
      updated_at: new Date().toISOString(),
    })
    .eq("appointment_id", appt.id);

  return timeline;
}
