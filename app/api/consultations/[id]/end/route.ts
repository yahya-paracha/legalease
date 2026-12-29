import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getErrorMessage } from "@/lib/errors";
import {
  findConsultationSession,
  getDbClient,
  recordPresenceEventAndRecompute,
} from "@/lib/services/consultations";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/consultations/[id]/end
 *
 * Ends the active video consultation session using a trusted server timestamp,
 * closes any active overlapping connection segment, records `ended_by`,
 * transitions the consultation status to `awaiting_confirmation`.
 */
export async function POST(_request: Request, { params }: RouteParams) {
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
        { error: "Forbidden: You are not authorized to end this consultation." },
        { status: 403 }
      );
    }

    const participantRole: "citizen" | "lawyer" | "system" = isLawyer
      ? "lawyer"
      : isCitizen
      ? "citizen"
      : "system";

    const nowIso = new Date().toISOString();

    const { timeline } = await recordPresenceEventAndRecompute({
      consultation_id: session.id,
      user_id: user.id,
      participant_role: participantRole,
      event_type: "consultation_ended",
      occurred_at: nowIso,
      provider_event_id: `manual-end-${session.id}`,
      raw_payload: {
        endedByUserId: user.id,
        endedByRole: participantRole,
        endedAt: nowIso,
      },
    });

    const supabase = await getDbClient();
    if (supabase) {
      await supabase
        .from("consultation_sessions")
        .update({
          ended_by: user.id,
          ended_at: timeline.ended_at || nowIso,
          status: timeline.status,
          updated_at: nowIso,
        })
        .eq("id", session.id);

      // Notify both participants to confirm consultation completion
      await supabase.from("notifications").insert([
        {
          user_id: appt.citizen_id,
          type: "consultation_awaiting_confirmation",
          title: "Confirm Video Consultation Completion",
          message: `Your video consultation session has ended (Verified duration: ${Math.floor(
            timeline.total_duration_seconds / 60
          )}m ${timeline.total_duration_seconds % 60}s). Please confirm completion.`,
          metadata: {
            appointment_id: appt.id,
            consultation_id: session.id,
            verified_duration_seconds: timeline.total_duration_seconds,
          },
        },
        {
          user_id: appt.lawyer_id,
          type: "consultation_awaiting_confirmation",
          title: "Confirm Video Consultation Completion",
          message: `Your video consultation session has ended (Verified duration: ${Math.floor(
            timeline.total_duration_seconds / 60
          )}m ${timeline.total_duration_seconds % 60}s). Please confirm completion.`,
          metadata: {
            appointment_id: appt.id,
            consultation_id: session.id,
            verified_duration_seconds: timeline.total_duration_seconds,
          },
        },
      ]);
    }



    return NextResponse.json({
      success: true,
      consultationId: session.id,
      appointmentId: appt.id,
      status: timeline.status,
      startedAt: timeline.started_at,
      endedAt: timeline.ended_at || nowIso,
      totalDurationSeconds: timeline.total_duration_seconds,
      segments: timeline.segments,
    });
  } catch (err) {
    console.error("[api/consultations/[id]/end]", err);
    return NextResponse.json(
      { error: getErrorMessage(err) || "Failed to end consultation." },
      { status: 500 }
    );
  }
}
