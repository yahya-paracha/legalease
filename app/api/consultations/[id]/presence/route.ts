import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getErrorMessage } from "@/lib/errors";
import {
  findConsultationSession,
  recordPresenceEventAndRecompute,
  type PresenceEventType,
} from "@/lib/services/consultations";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const ALLOWED_PRESENCE_EVENTS: Set<PresenceEventType> = new Set([
  "participant_joined",
  "participant_left",
  "both_connected",
  "participant_disconnected",
  "participant_reconnected",
  "consultation_ended",
  "room_started",
  "room_finished",
]);

/**
 * POST /api/consultations/[id]/presence
 *
 * Receives presence events from the Jitsi consultation client (or server callbacks)
 * and idempotently recalculates the authoritative timeline and overlapping intervals.
 */
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { id } = await params;
    const session = await findConsultationSession(id);
    if (!session) {
      return NextResponse.json(
        { error: "Consultation session not found." },
        { status: 404 }
      );
    }

    const appt = Array.isArray(session.appointment)
      ? session.appointment[0]
      : session.appointment;

    if (!appt) {
      return NextResponse.json(
        { error: "Associated appointment not found." },
        { status: 404 }
      );
    }

    const isCitizen = appt.citizen_id === user.id;
    const isLawyer = appt.lawyer_id === user.id;
    const isAdmin = profile.role === "admin";

    if (!isCitizen && !isLawyer && !isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized for this consultation." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawEventType = typeof body.event_type === "string" ? body.event_type.trim() : "";

    if (!ALLOWED_PRESENCE_EVENTS.has(rawEventType as PresenceEventType)) {
      return NextResponse.json(
        { error: `Invalid presence event_type: ${rawEventType}` },
        { status: 400 }
      );
    }

    const eventType = rawEventType as PresenceEventType;
    const participantRole: "citizen" | "lawyer" | "system" = isLawyer
      ? "lawyer"
      : isCitizen
      ? "citizen"
      : "system";

    const occurredAt =
      typeof body.occurred_at === "string" && !isNaN(Date.parse(body.occurred_at))
        ? new Date(body.occurred_at).toISOString()
        : new Date().toISOString();

    const providerEventId =
      typeof body.provider_event_id === "string" && body.provider_event_id.trim()
        ? body.provider_event_id.trim()
        : `jitsi-${session.id}-${user.id}-${eventType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const { duplicate, timeline } = await recordPresenceEventAndRecompute({
      consultation_id: session.id,
      user_id: user.id,
      participant_role: participantRole,
      event_type: eventType,
      occurred_at: occurredAt,
      provider_event_id: providerEventId,
      raw_payload: {
        provider: "jitsi",
        role: participantRole,
        room_name: session.room_name,
        clientTimestamp: body.occurred_at || null,
      },
    });

    return NextResponse.json({
      success: true,
      duplicate,
      consultationId: session.id,
      status: timeline.status,
      isTimerRunning: timeline.is_timer_running,
      totalDurationSeconds: timeline.total_duration_seconds,
      liveDurationSeconds: timeline.live_duration_seconds,
    });
  } catch (err) {
    console.error("[api/consultations/[id]/presence]", err);
    return NextResponse.json(
      { error: getErrorMessage(err) || "Failed to record consultation presence." },
      { status: 500 }
    );
  }
}
