import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getErrorMessage } from "@/lib/errors";
import {
  findConsultationSession,
  getDbClient,
  recomputeAndPersistConsultationState,
  recordPresenceEventAndRecompute,
} from "@/lib/services/consultations";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/consultations/[id]/status
 *
 * Returns authoritative server-calculated consultation duration, active overlapping
 * segment state, participant presence, and two-sided confirmation status.
 */
export async function GET(_request: Request, { params }: RouteParams) {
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
        { error: "Forbidden: You do not have access to this consultation." },
        { status: 403 }
      );
    }

    // Recompute timeline as of current server time
    let timeline = await recomputeAndPersistConsultationState(session.id);

    const scheduledDurationSeconds = (appt.duration_minutes || 60) * 60;
    const isActiveStatus =
      timeline.status === "in_progress" ||
      timeline.status === "reconnecting" ||
      timeline.status === "waiting_for_participants";

    let autoEnded = false;
    if (isActiveStatus && timeline.live_duration_seconds >= scheduledDurationSeconds) {
      const nowIso = new Date().toISOString();
      const autoEndResult = await recordPresenceEventAndRecompute({
        consultation_id: session.id,
        user_id: null,
        participant_role: "system",
        event_type: "consultation_ended",
        occurred_at: nowIso,
        provider_event_id: `auto-end-${session.id}`,
        raw_payload: {
          reason: "scheduled_duration_reached",
          scheduledDurationSeconds,
          endedAt: nowIso,
        },
      });
      timeline = autoEndResult.timeline;
      autoEnded = true;

      const adminDb = await getDbClient();
      if (adminDb) {
        await adminDb
          .from("consultation_sessions")
          .update({
            ended_at: timeline.ended_at || nowIso,
            status: timeline.status,
            updated_at: nowIso,
          })
          .eq("id", session.id);

        if (!autoEndResult.duplicate) {
          const mins = Math.floor(timeline.total_duration_seconds / 60);
          const secs = timeline.total_duration_seconds % 60;
          await adminDb.from("notifications").insert([
            {
              user_id: appt.citizen_id,
              type: "consultation_awaiting_confirmation",
              title: "Consultation Time Completed — Confirm Session",
              message: `Your scheduled video consultation duration has ended (Verified duration: ${mins}m ${secs}s). Please confirm completion.`,
              metadata: {
                appointment_id: appt.id,
                consultation_id: session.id,
                verified_duration_seconds: timeline.total_duration_seconds,
                auto_ended: true,
              },
            },
            {
              user_id: appt.lawyer_id,
              type: "consultation_awaiting_confirmation",
              title: "Consultation Time Completed — Confirm Session",
              message: `Your scheduled video consultation duration has ended (Verified duration: ${mins}m ${secs}s). Please confirm completion.`,
              metadata: {
                appointment_id: appt.id,
                consultation_id: session.id,
                verified_duration_seconds: timeline.total_duration_seconds,
                auto_ended: true,
              },
            },
          ]);
        }
      }
    }

    // Re-fetch updated session for confirmation timestamps
    const supabase = await getDbClient();
    const { data: latestSession } = supabase
      ? await supabase
          .from("consultation_sessions")
          .select("*")
          .eq("id", session.id)
          .maybeSingle()
      : { data: session };

    const activeSession = latestSession || session;
    const remainingScheduledSeconds = Math.max(
      0,
      scheduledDurationSeconds - timeline.live_duration_seconds
    );

    return NextResponse.json({
      consultationId: activeSession.id,
      appointmentId: appt.id,
      roomName: activeSession.room_name,
      status: timeline.status,
      autoEnded,
      isTimerRunning: timeline.is_timer_running,
      startedAt: timeline.started_at,
      endedAt: timeline.ended_at,
      totalDurationSeconds: timeline.total_duration_seconds,
      liveDurationSeconds: timeline.live_duration_seconds,
      scheduledDurationMinutes: appt.duration_minutes || 60,
      scheduledDurationSeconds,
      remainingScheduledSeconds,
      lawyerConfirmedAt: activeSession.lawyer_confirmed_at,
      citizenConfirmedAt: activeSession.citizen_confirmed_at,
      lawyerDisputedAt: activeSession.lawyer_disputed_at,
      citizenDisputedAt: activeSession.citizen_disputed_at,
      disputeReason: activeSession.dispute_reason,
      participants: {
        citizen: timeline.citizen,
        lawyer: timeline.lawyer,
      },
      segments: timeline.segments,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[api/consultations/[id]/status]", err);
    return NextResponse.json(
      { error: getErrorMessage(err) || "Failed to fetch consultation status." },
      { status: 500 }
    );
  }
}
