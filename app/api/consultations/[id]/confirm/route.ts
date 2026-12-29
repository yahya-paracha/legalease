import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getErrorMessage } from "@/lib/errors";
import {
  findConsultationSession,
  getDbClient,
  recomputeAndPersistConsultationState,
} from "@/lib/services/consultations";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/consultations/[id]/confirm
 * Body: { action?: "confirm" | "dispute" | "admin_resolve", reason?: string, resolution?: "mutually_confirmed" | "completed" | "cancelled" }
 *
 * Implements Two-Sided Consultation Verification:
 * - Stores separate confirmation timestamps for lawyer (`lawyer_confirmed_at`) and citizen (`citizen_confirmed_at`).
 * - If both confirm, transitions consultation status to `mutually_confirmed` and marks appointment `completed`.
 * - If only one confirms, keeps status as `awaiting_confirmation` pending the other participant / admin review.
 * - If either participant disputes, sets status to `disputed` and records the dispute timestamp & reason for Admin investigation.
 * - Never allows client-supplied duration values to alter `total_duration_seconds`.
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
        { error: "Forbidden: You are not a participant in this consultation." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = body.action === "dispute"
      ? "dispute"
      : body.action === "admin_resolve"
      ? "admin_resolve"
      : "confirm";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    const supabase = await getDbClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Database connection unavailable." },
        { status: 503 }
      );
    }

    const nowIso = new Date().toISOString();

    // Admin dispute resolution path
    if (action === "admin_resolve") {
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Only administrators can resolve disputed consultations." },
          { status: 403 }
        );
      }

      const resolutionStatus =
        body.resolution === "cancelled" ? "cancelled" : "completed";

      await supabase
        .from("consultation_sessions")
        .update({
          status: resolutionStatus,
          dispute_reason: reason
            ? `${session.dispute_reason ? `${session.dispute_reason} | ` : ""}Admin Resolution: ${reason}`
            : session.dispute_reason,
          updated_at: nowIso,
        })
        .eq("id", session.id);

      if (resolutionStatus === "completed") {
        await supabase
          .from("appointments")
          .update({
            status: "completed",
            completed_at: nowIso,
            completed_by: "admin",
            settlement_status:
              appt.payment_status === "paid" ? "eligible" : appt.settlement_status,
            updated_at: nowIso,
          })
          .eq("id", appt.id);
      }

      await supabase.from("admin_audit_logs").insert({
        admin_id: user.id,
        action: "resolve_consultation_dispute",
        entity_type: "consultation_session",
        entity_id: session.id,
        new_values: {
          status: resolutionStatus,
          reason,
          verified_duration_seconds: session.total_duration_seconds,
        },
      });

      return NextResponse.json({
        success: true,
        consultationId: session.id,
        appointmentId: appt.id,
        status: resolutionStatus,
        totalDurationSeconds: session.total_duration_seconds,
      });
    }

    // Participant confirm or dispute
    const updatePayload: Record<string, unknown> = {
      updated_at: nowIso,
    };

    if (action === "dispute") {
      if (!reason) {
        return NextResponse.json(
          { error: "Please provide a reason for disputing the consultation." },
          { status: 400 }
        );
      }
      if (isLawyer) {
        updatePayload.lawyer_disputed_at = nowIso;
      } else if (isCitizen) {
        updatePayload.citizen_disputed_at = nowIso;
      }
      updatePayload.dispute_reason = reason;
    } else {
      // Confirm completion
      if (isLawyer) {
        updatePayload.lawyer_confirmed_at = session.lawyer_confirmed_at || nowIso;
        updatePayload.lawyer_disputed_at = null;
      } else if (isCitizen) {
        updatePayload.citizen_confirmed_at = session.citizen_confirmed_at || nowIso;
        updatePayload.citizen_disputed_at = null;
      }
    }

    await supabase
      .from("consultation_sessions")
      .update(updatePayload)
      .eq("id", session.id);

    // Recompute timeline & authoritative status (duration remains strictly from connection events)
    const timeline = await recomputeAndPersistConsultationState(session.id);

    const { data: updatedSession } = await supabase
      .from("consultation_sessions")
      .select("*")
      .eq("id", session.id)
      .single();

    // If both confirmed, mark appointment completed and eligible for payout settlement
    if (timeline.status === "mutually_confirmed") {
      await supabase
        .from("appointments")
        .update({
          status: "completed",
          completed_at: nowIso,
          completed_by: isLawyer ? "lawyer" : "citizen",
          settlement_status:
            appt.payment_status === "paid" ? "eligible" : appt.settlement_status,
          updated_at: nowIso,
        })
        .eq("id", appt.id);
    }

    return NextResponse.json({
      success: true,
      consultationId: session.id,
      appointmentId: appt.id,
      status: timeline.status,
      totalDurationSeconds: timeline.total_duration_seconds,
      lawyerConfirmedAt: updatedSession?.lawyer_confirmed_at || null,
      citizenConfirmedAt: updatedSession?.citizen_confirmed_at || null,
      lawyerDisputedAt: updatedSession?.lawyer_disputed_at || null,
      citizenDisputedAt: updatedSession?.citizen_disputed_at || null,
      disputeReason: updatedSession?.dispute_reason || null,
    });
  } catch (err) {
    console.error("[api/consultations/[id]/confirm]", err);
    return NextResponse.json(
      { error: getErrorMessage(err) || "Failed to record consultation confirmation." },
      { status: 500 }
    );
  }
}
