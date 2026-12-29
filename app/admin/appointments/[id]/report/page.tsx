import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Activity,
  Clock,
  ShieldCheck,
  AlertTriangle,
  User,
  Scale,
  Video,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import {
  findConsultationSession,
  getDbClient,
  recomputeAndPersistConsultationState,
} from "@/lib/services/consultations";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConsultationDisputeResolver } from "@/components/admin/consultation-dispute-resolver";

export const metadata: Metadata = {
  title: "Consultation Telemetry & Audit Report | LegalEase Admin",
  description:
    "Server-verified LiveKit consultation intervals, participant connection timeline, and two-sided confirmation audit.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

function formatDurationDetailed(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}m ${String(s).padStart(2, "0")}s (${safe}s)`;
}

export default async function AdminConsultationReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await findConsultationSession(id);
  if (!session) {
    notFound();
  }

  const appt = Array.isArray(session.appointment)
    ? session.appointment[0]
    : session.appointment;

  if (!appt) {
    notFound();
  }

  const supabase = await getDbClient();
  if (!supabase) {
    notFound();
  }

  const timeline = await recomputeAndPersistConsultationState(session.id);

  const [
    { data: latestSession },
    { data: citizenProfile },
    { data: lawyerProfile },
    { data: presenceEvents },
    { data: segments },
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
  ]);

  const s = latestSession || session;
  const scheduledMinutes = appt.duration_minutes || s.booked_duration_minutes || 60;
  const actualVerifiedSeconds =
    timeline.ended_at !== null
      ? timeline.total_duration_seconds
      : timeline.live_duration_seconds;

  const isDisputed = Boolean(
    s.lawyer_disputed_at || s.citizen_disputed_at || timeline.status === "disputed"
  );

  const activeSegments =
    segments && segments.length > 0 ? segments : timeline.segments;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <Link
            href="/admin/appointments"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0A2843]"
          >
            <ArrowLeft className="size-3.5" />
            Back to All Consultations
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap pt-1">
            <h1 className="font-heading text-2xl font-bold text-[#0A2843]">
              LiveKit Consultation Verification Report
            </h1>
            <Badge
              className={`text-xs capitalize ${
                timeline.status === "mutually_confirmed" || timeline.status === "completed"
                  ? "bg-[#0CA275] text-white"
                  : isDisputed
                  ? "bg-rose-600 text-white"
                  : "bg-amber-500 text-white"
              }`}
            >
              Session: {timeline.status.replace(/_/g, " ")}
            </Badge>
            <Badge
              variant="outline"
              className={`text-xs capitalize ${
                appt.status === "confirmed" || appt.status === "completed"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                  : appt.status === "cancelled"
                  ? "bg-rose-50 text-rose-700 border-rose-300"
                  : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
            >
              Booking: {appt.status}
            </Badge>
            <Badge
              variant="outline"
              className={`text-xs capitalize ${
                appt.payment_status === "paid"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                  : "bg-slate-100 text-slate-700 border-slate-300"
              }`}
            >
              Payment: {appt.payment_status || "unpaid"}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 font-mono">
            Consultation ID: <strong>{s.id}</strong> · Appointment ID:{" "}
            <strong>{appt.id}</strong> · Room: <strong>{s.room_name}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="text-xs">
            <a
              href={`/api/consultations/${s.id}/report`}
              target="_blank"
              rel="noreferrer"
            >
              Export JSON Audit Report
            </a>
          </Button>
        </div>
      </div>

      {/* Booking & Escrow Guidance Notice for Pending/Unpaid Appointments */}
      {appt.payment_status !== "paid" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900">
                Escrow Payment Status: <span className="uppercase text-amber-800">{appt.payment_status || "unpaid"}</span> · Booking: <span className="uppercase text-slate-700">{appt.status}</span>
              </p>
              <p className="text-slate-600">
                Live consultation rooms unlock automatically once the booking is confirmed and escrow payment is verified.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="h-8 text-xs shrink-0 bg-white border-amber-300 hover:bg-amber-100 text-[#0A2843]">
            <Link href="/admin/appointments">Manage Booking & Escrow</Link>
          </Button>
        </div>
      )}

      {/* Booking & Escrow Guidance Notice for Pending/Unpaid Appointments */}
      {appt.payment_status !== "paid" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900">
                Escrow Payment Status: <span className="uppercase text-amber-800">{appt.payment_status || "unpaid"}</span> · Booking: <span className="uppercase text-slate-700">{appt.status}</span>
              </p>
              <p className="text-slate-600">
                Live consultation rooms unlock automatically once the booking is confirmed and escrow payment is verified.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="h-8 text-xs shrink-0 bg-white border-amber-300 hover:bg-amber-100 text-[#0A2843]">
            <Link href="/admin/appointments">Manage Booking & Escrow</Link>
          </Button>
        </div>
      )}

      {/* Dispute / Admin Investigation Resolver */}
      {(isDisputed ||
        timeline.status === "awaiting_confirmation" ||
        timeline.status === "disputed") && (
        <ConsultationDisputeResolver
          consultationId={s.id}
          currentStatus={timeline.status}
          currentDisputeReason={s.dispute_reason}
        />
      )}

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-slate-200">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Clock className="size-3.5 text-[#0CA275]" />
              Actual Verified Duration
            </span>
            <p className="font-heading text-2xl font-bold text-[#0A2843]">
              {formatDurationDetailed(actualVerifiedSeconds)}
            </p>
            <p className="text-[11px] text-[#0CA275] font-medium">
              Strictly overlapping connected intervals
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Calendar className="size-3.5 text-blue-600" />
              Scheduled Duration
            </span>
            <p className="font-heading text-2xl font-bold text-slate-800">
              {scheduledMinutes} mins ({scheduledMinutes * 60}s)
            </p>
            <p className="text-[11px] text-slate-500">
              {appt.appointment_date} ({appt.start_time?.slice(0, 5)} –{" "}
              {appt.end_time?.slice(0, 5)})
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Video className="size-3.5 text-purple-600" />
              Session Start & End
            </span>
            <p className="text-xs font-semibold text-slate-800">
              Start:{" "}
              <span className="font-mono">
                {timeline.started_at
                  ? new Date(timeline.started_at).toLocaleString()
                  : "Not started (Both never overlapped)"}
              </span>
            </p>
            <p className="text-xs font-semibold text-slate-800">
              End:{" "}
              <span className="font-mono">
                {timeline.ended_at
                  ? new Date(timeline.ended_at).toLocaleString()
                  : "In progress / Open"}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              Two-Sided Verification
            </span>
            <p className="text-xs font-semibold text-slate-800">
              Advocate:{" "}
              {s.lawyer_confirmed_at ? (
                <span className="text-emerald-700">Confirmed</span>
              ) : s.lawyer_disputed_at ? (
                <span className="text-rose-600">Disputed</span>
              ) : (
                <span className="text-amber-600">Pending</span>
              )}
            </p>
            <p className="text-xs font-semibold text-slate-800">
              Citizen:{" "}
              {s.citizen_confirmed_at ? (
                <span className="text-emerald-700">Confirmed</span>
              ) : s.citizen_disputed_at ? (
                <span className="text-rose-600">Disputed</span>
              ) : (
                <span className="text-amber-600">Pending</span>
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Lawyer & Citizen Detailed Participant Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-slate-200">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-heading text-[#0A2843] flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Scale className="size-4 text-[#0CA275]" />
                Advocate Details & Telemetry
              </span>
              <Badge
                variant="outline"
                className={
                  s.lawyer_confirmed_at
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                    : s.lawyer_disputed_at
                    ? "bg-rose-50 text-rose-700 border-rose-200 text-[10px]"
                    : "bg-amber-50 text-amber-800 border-amber-200 text-[10px]"
                }
              >
                {s.lawyer_confirmed_at
                  ? "Confirmed Completion"
                  : s.lawyer_disputed_at
                  ? "Disputed"
                  : "Confirmation Pending"}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Full Name:</span>
              <span className="font-semibold text-slate-900">
                {lawyerProfile?.full_name || "Advocate"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Email & Phone:</span>
              <span className="text-slate-800">
                {lawyerProfile?.email} {lawyerProfile?.phone ? `· ${lawyerProfile.phone}` : ""}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">User ID (LiveKit Identity):</span>
              <span className="font-mono text-[11px] text-slate-700">{appt.lawyer_id}</span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2">
              <span className="text-slate-500">First Joined Room:</span>
              <span className="font-mono text-slate-800">
                {timeline.lawyer.first_joined_at
                  ? new Date(timeline.lawyer.first_joined_at).toLocaleString()
                  : "Never joined"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Last Left Room:</span>
              <span className="font-mono text-slate-800">
                {timeline.lawyer.last_left_at
                  ? new Date(timeline.lawyer.last_left_at).toLocaleString()
                  : timeline.lawyer.is_connected
                  ? "Currently Connected"
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Individual Presence Time:</span>
              <span className="font-bold text-[#0A2843]">
                {formatDurationDetailed(timeline.lawyer.total_connected_seconds)}
              </span>
            </div>
            {s.lawyer_confirmed_at && (
              <div className="flex justify-between text-emerald-700 pt-1">
                <span>Confirmed At:</span>
                <span className="font-mono">
                  {new Date(s.lawyer_confirmed_at).toLocaleString()}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-base font-heading text-[#0A2843] flex items-center justify-between">
              <span className="flex items-center gap-2">
                <User className="size-4 text-[#0CA275]" />
                Citizen Details & Telemetry
              </span>
              <Badge
                variant="outline"
                className={
                  s.citizen_confirmed_at
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                    : s.citizen_disputed_at
                    ? "bg-rose-50 text-rose-700 border-rose-200 text-[10px]"
                    : "bg-amber-50 text-amber-800 border-amber-200 text-[10px]"
                }
              >
                {s.citizen_confirmed_at
                  ? "Confirmed Completion"
                  : s.citizen_disputed_at
                  ? "Disputed"
                  : "Confirmation Pending"}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Full Name:</span>
              <span className="font-semibold text-slate-900">
                {citizenProfile?.full_name || "Citizen"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Email & Phone:</span>
              <span className="text-slate-800">
                {citizenProfile?.email}{" "}
                {citizenProfile?.phone ? `· ${citizenProfile.phone}` : ""}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">User ID (LiveKit Identity):</span>
              <span className="font-mono text-[11px] text-slate-700">{appt.citizen_id}</span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2">
              <span className="text-slate-500">First Joined Room:</span>
              <span className="font-mono text-slate-800">
                {timeline.citizen.first_joined_at
                  ? new Date(timeline.citizen.first_joined_at).toLocaleString()
                  : "Never joined"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Last Left Room:</span>
              <span className="font-mono text-slate-800">
                {timeline.citizen.last_left_at
                  ? new Date(timeline.citizen.last_left_at).toLocaleString()
                  : timeline.citizen.is_connected
                  ? "Currently Connected"
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Individual Presence Time:</span>
              <span className="font-bold text-[#0A2843]">
                {formatDurationDetailed(timeline.citizen.total_connected_seconds)}
              </span>
            </div>
            {s.citizen_confirmed_at && (
              <div className="flex justify-between text-emerald-700 pt-1">
                <span>Confirmed At:</span>
                <span className="font-mono">
                  {new Date(s.citizen_confirmed_at).toLocaleString()}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Overlapping Connection Segments Table */}
      <Card className="border-slate-200">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-base font-heading text-[#0A2843] flex items-center gap-2">
            <CheckCircle2 className="size-4 text-[#0CA275]" />
            Verified Overlapping Connection Segments (Both Participants Connected)
          </CardTitle>
          <CardDescription className="text-xs">
            Only intervals where both the Advocate and Citizen were simultaneously connected in the LiveKit room count toward the official verified duration.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {activeSegments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No overlapping connection segments recorded yet (both participants have not been connected simultaneously).
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Segment #</th>
                  <th className="px-4 py-2.5">Overlap Start (Server Time)</th>
                  <th className="px-4 py-2.5">Overlap End (Server Time)</th>
                  <th className="px-4 py-2.5 text-right">Verified Segment Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeSegments.map((seg, idx) => (
                  <tr key={`${seg.started_at}-${idx}`}>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      Interval #{idx + 1}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {new Date(seg.started_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {seg.ended_at ? new Date(seg.ended_at).toLocaleString() : "Active (In Progress)"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#0CA275]">
                      {formatDurationDetailed(seg.duration_seconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Complete Connection, Disconnection & Reconnection History */}
      <Card className="border-slate-200">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-base font-heading text-[#0A2843] flex items-center gap-2">
            <Activity className="size-4 text-blue-600" />
            Chronological Connection, Disconnection & Reconnection Audit Log
          </CardTitle>
          <CardDescription className="text-xs">
            Immutable server-verified LiveKit webhook & presence events (`consultation_presence_events`)
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {(!presenceEvents || presenceEvents.length === 0) ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No presence events recorded for this consultation yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Occurred At (Server Timestamp)</th>
                  <th className="px-4 py-2.5">Event Type</th>
                  <th className="px-4 py-2.5">Participant Role & ID</th>
                  <th className="px-4 py-2.5">Provider Event ID (Idempotency Key)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {presenceEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {new Date(ev.occurred_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-mono ${
                          ev.event_type.includes("join") || ev.event_type.includes("reconnect")
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : ev.event_type.includes("left") || ev.event_type.includes("disconnect")
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-slate-100 text-slate-800 border-slate-200"
                        }`}
                      >
                        {ev.event_type}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 capitalize text-slate-800">
                      <strong>{ev.participant_role || "system"}</strong>
                      {ev.user_id && (
                        <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                          ({ev.user_id.slice(0, 8)}…)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {ev.provider_event_id}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
