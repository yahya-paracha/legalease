import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getErrorMessage } from "@/lib/errors";
import {
  createLiveKitParticipantToken,
  ensureConsultationSessionForAppointment,
  getDbClient,
} from "@/lib/services/consultations";

/**
 * POST /api/consultations/token
 * Body: { appointmentId: string }
 *
 * Authenticates the caller, verifies appointment ownership, role, consultation_type,
 * booking confirmation status, and payment status, ensures a unique LiveKit room
 * and consultation_session exist, and returns a signed LiveKit JWT + server URL.
 */
export async function POST(request: Request) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const appointmentId =
      typeof body.appointmentId === "string" ? body.appointmentId.trim() : "";

    if (!appointmentId) {
      return NextResponse.json(
        { error: "Missing required appointmentId." },
        { status: 400 }
      );
    }

    const supabase = await getDbClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Database connection unavailable." },
        { status: 503 }
      );
    }

    const { data: appt, error: apptErr } = await supabase
      .from("appointments")
      .select(
        "id, citizen_id, lawyer_id, appointment_date, start_time, end_time, consultation_type, status, payment_status, duration_minutes, subject"
      )
      .eq("id", appointmentId)
      .maybeSingle();

    if (apptErr || !appt) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
    }

    // Strict ownership & role check: only the assigned citizen or assigned lawyer may join
    const isCitizen = appt.citizen_id === user.id;
    const isLawyer = appt.lawyer_id === user.id;

    if (!isCitizen && !isLawyer) {
      return NextResponse.json(
        {
          error:
            "Unauthorized: You are not an assigned participant for this consultation.",
        },
        { status: 403 }
      );
    }

    const participantRole: "citizen" | "lawyer" = isLawyer ? "lawyer" : "citizen";

    if (appt.consultation_type !== "video") {
      return NextResponse.json(
        { error: "This appointment is not configured as a video consultation." },
        { status: 400 }
      );
    }

    const isDevBypass =
      process.env.NODE_ENV === "development" ||
      process.env.VIDEO_SKIP_TIME_CHECK === "true" ||
      process.env.NEXT_PUBLIC_VIDEO_SKIP_TIME_CHECK === "true";

    if (!isDevBypass && appt.status !== "confirmed" && appt.status !== "completed") {
      return NextResponse.json(
        {
          error: `Video consultation is only available for confirmed appointments (current status: ${appt.status}).`,
        },
        { status: 400 }
      );
    }

    // Verify payment status before allowing consultation (bypassed in dev if enabled)
    if (!isDevBypass && appt.payment_status !== "paid" && appt.payment_status !== "waived") {
      return NextResponse.json(
        {
          error:
            "Payment verification required: Please complete escrow payment before joining the video consultation room.",
        },
        { status: 402 }
      );
    }

    // Optional strict time-window enforcement (opt-in via VIDEO_ENFORCE_TIME_WINDOW=true, Asia/Karachi PKT)
    const enforceTimeWindow = process.env.VIDEO_ENFORCE_TIME_WINDOW === "true";

    if (enforceTimeWindow && appt.appointment_date && appt.start_time && appt.end_time) {
      const dateOnly = String(appt.appointment_date).slice(0, 10);
      const startHms = String(appt.start_time).slice(0, 8);
      const endHms = String(appt.end_time).slice(0, 8);
      const now = new Date();
      const windowStart = new Date(`${dateOnly}T${startHms}+05:00`);
      windowStart.setMinutes(windowStart.getMinutes() - 15);
      const windowEnd = new Date(`${dateOnly}T${endHms}+05:00`);
      windowEnd.setMinutes(windowEnd.getMinutes() + 30);

      if (!Number.isNaN(windowStart.getTime()) && !Number.isNaN(windowEnd.getTime())) {
        if (now < windowStart || now > windowEnd) {
          return NextResponse.json(
            {
              error: `Consultation room opens 15 minutes before scheduled start (${startHms.slice(0, 5)} PKT) and closes 30 minutes after scheduled end (${endHms.slice(0, 5)} PKT).`,
              windowStart: windowStart.toISOString(),
              windowEnd: windowEnd.toISOString(),
            },
            { status: 403 }
          );
        }
      }
    }

    // Ensure consultation_sessions and consultation_participants rows exist
    const session = await ensureConsultationSessionForAppointment(appt);

    if (
      session.status === "cancelled" ||
      session.status === "mutually_confirmed" ||
      session.status === "completed"
    ) {
      return NextResponse.json(
        {
          error: `This consultation session has already concluded (${session.status}).`,
          consultationId: session.id,
          status: session.status,
        },
        { status: 409 }
      );
    }

    const displayName =
      profile.full_name ||
      user.email ||
      (participantRole === "lawyer" ? "Advocate" : "Citizen");

    const isModerator = participantRole === "lawyer";

    const { token, serverUrl } = await createLiveKitParticipantToken({
      roomName: session.room_name,
      participantIdentity: user.id,
      participantName: displayName,
      role: participantRole,
      appointmentId: appt.id,
      consultationId: session.id,
      isModerator,
    });

    return NextResponse.json({
      provider: "livekit",
      serverUrl,
      token,
      roomName: session.room_name,
      consultationId: session.id,
      appointmentId: appt.id,
      role: participantRole,
      isModerator,
      hostRole: "lawyer",
      userId: user.id,
      displayName,
      scheduledDurationMinutes: appt.duration_minutes || 60,
      status: session.status,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[api/consultations/token]", err);
    return NextResponse.json(
      { error: getErrorMessage(err) || "Failed to initialize consultation session." },
      { status: 500 }
    );
  }
}
