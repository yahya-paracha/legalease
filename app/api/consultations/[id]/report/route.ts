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
 * GET /api/consultations/[id]/report
 *
 * Returns the complete verified consultation telemetry and audit report:
 * - Consultation ID & Appointment ID
 * - Lawyer details & Citizen details
 * - Scheduled duration vs Actual verified overlapping duration
 * - Consultation start and end timestamps
 * - Participant connection history
 * - Disconnection and reconnection history (overlapping segments & presence events)
 * - Lawyer confirmation status & Citizen confirmation status
 * - Dispute status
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
        { error: "Forbidden: You do not have permission to view this consultation report." },
        { status: 403 }
      );
    }

    const supabase = await getDbClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Database connection unavailable." },
        { status: 503 }
      );
    }

    const timeline = await recomputeAndPersistConsultationState(session.id);

    const [
      { data: latestSession },
      { data: citizenProfile },
      { data: lawyerProfile },
      { data: presenceEvents },
      { data: segments },
      { data: participants },
    ] = await Promise.all([
      supabase
        .from("consultation_sessions")
        .select("*")
        .eq("id", session.id)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("id, full_name, email, phone, city")
        .eq("id", appt.citizen_id)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("id, full_name, email, phone, city")
        .eq("id", appt.lawyer_id)
        .maybeSingle(),
      supabase
        .from("consultation_presence_events")
        .select("*")
        .eq("consultation_id", session.id)
        .order("occurred_at", { ascending: true }),
      supabase
        .from("consultation_segments")
        .select("*")
        .eq("consultation_id", session.id)
        .order("started_at", { ascending: true }),
      supabase
        .from("consultation_participants")
        .select("*")
        .eq("consultation_id", session.id),
    ]);

    const s = latestSession || session;
    const scheduledMinutes = appt.duration_minutes || s.booked_duration_minutes || 60;

    return NextResponse.json({
      consultationId: s.id,
      appointmentId: appt.id,
      roomName: s.room_name,
      status: timeline.status,
      subject: appt.subject,
      appointmentDate: appt.appointment_date,
      scheduledStartTime: appt.start_time,
      scheduledEndTime: appt.end_time,
      scheduledDurationMinutes: scheduledMinutes,
      scheduledDurationSeconds: scheduledMinutes * 60,
      actualVerifiedDurationSeconds:
        timeline.ended_at !== null
          ? timeline.total_duration_seconds
          : timeline.live_duration_seconds,
      startedAt: timeline.started_at,
      endedAt: timeline.ended_at,
      endedBy: s.ended_by || null,
      citizen: {
        id: appt.citizen_id,
        fullName: citizenProfile?.full_name || "Citizen",
        email: citizenProfile?.email || "",
        phone: citizenProfile?.phone || null,
        city: citizenProfile?.city || null,
        firstJoinedAt: timeline.citizen.first_joined_at,
        lastLeftAt: timeline.citizen.last_left_at,
        isConnected: timeline.citizen.is_connected,
        totalConnectedSeconds: timeline.citizen.total_connected_seconds,
        confirmedAt: s.citizen_confirmed_at || null,
        disputedAt: s.citizen_disputed_at || null,
      },
      lawyer: {
        id: appt.lawyer_id,
        fullName: lawyerProfile?.full_name || "Advocate",
        email: lawyerProfile?.email || "",
        phone: lawyerProfile?.phone || null,
        city: lawyerProfile?.city || null,
        firstJoinedAt: timeline.lawyer.first_joined_at,
        lastLeftAt: timeline.lawyer.last_left_at,
        isConnected: timeline.lawyer.is_connected,
        totalConnectedSeconds: timeline.lawyer.total_connected_seconds,
        confirmedAt: s.lawyer_confirmed_at || null,
        disputedAt: s.lawyer_disputed_at || null,
      },
      verification: {
        lawyerConfirmed: Boolean(s.lawyer_confirmed_at),
        lawyerConfirmedAt: s.lawyer_confirmed_at || null,
        citizenConfirmed: Boolean(s.citizen_confirmed_at),
        citizenConfirmedAt: s.citizen_confirmed_at || null,
        mutuallyConfirmed: Boolean(
          s.lawyer_confirmed_at &&
            s.citizen_confirmed_at &&
            !s.lawyer_disputed_at &&
            !s.citizen_disputed_at
        ),
        isDisputed: Boolean(s.lawyer_disputed_at || s.citizen_disputed_at),
        lawyerDisputedAt: s.lawyer_disputed_at || null,
        citizenDisputedAt: s.citizen_disputed_at || null,
        disputeReason: s.dispute_reason || null,
      },
      segments: segments && segments.length > 0 ? segments : timeline.segments,
      participants: participants || [timeline.citizen, timeline.lawyer],
      presenceEvents: presenceEvents || [],
      derivedMilestones: timeline.derived_milestones,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[api/consultations/[id]/report]", err);
    return NextResponse.json(
      { error: getErrorMessage(err) || "Failed to generate consultation report." },
      { status: 500 }
    );
  }
}
