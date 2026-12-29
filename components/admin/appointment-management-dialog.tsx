"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getErrorMessage } from "@/lib/errors";
import {
  Clock,
  User,
  Scale,
  Video,
  Phone,
  Building2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  CheckCircle2,
  DollarSign,
  Loader2,
  Star,
  Activity,
  ShieldCheck,
  Calendar,
  CreditCard,
  FileText,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  adminCancelAppointmentAction,
  adminSettleAppointmentAction,
} from "@/app/actions/admin";
import { formatRate } from "@/lib/data/lawyers";
import { formatTimeRange12h } from "@/lib/utils/time";

interface AppointmentDetailsRecord {
  id: string;
  appointment_date: string;
  start_time: string;
  end_time: string;
  consultation_type: string;
  duration_minutes?: number | null;
  legal_category?: string | null;
  subject: string;
  description?: string | null;
  status: string;
  consultation_fee: number;
  platform_fee: number | null;
  tax_amount: number | null;
  total_amount: number | null;
  lawyer_receivable: number | null;
  payment_status: string;
  settlement_status?: string | null;
  settlement_reference?: string | null;
  completed_at?: string | null;
  completed_by?: string | null;
  early_completion_reason?: string | null;
  completed_early?: boolean | null;
  rating_submitted?: boolean | null;
  stripe_session_id?: string | null;
  cancelled_by?: string | null;
  cancellation_reason?: string | null;
  citizen?: {
    full_name: string | null;
    email: string | null;
    phone?: string | null;
  } | null;
  lawyer?: {
    full_name: string | null;
    email: string | null;
    city?: string | null;
  } | null;
  session_info?: {
    id?: string;
    room_name?: string | null;
    started_at?: string | null;
    ended_at?: string | null;
    total_duration_seconds?: number | null;
    lawyer_confirmed_at?: string | null;
    citizen_confirmed_at?: string | null;
    lawyer_disputed_at?: string | null;
    citizen_disputed_at?: string | null;
    dispute_reason?: string | null;
    session_started_at?: string | null;
    session_ended_at?: string | null;
    actual_duration_seconds?: number | null;
    status?: string | null;
  } | null;
  join_events_count?: number;
}

interface LiveReportSummary {
  consultationId: string;
  roomName: string;
  status: string;
  actualVerifiedDurationSeconds: number;
  scheduledDurationMinutes: number;
  startedAt: string | null;
  endedAt: string | null;
  verification: {
    lawyerConfirmed: boolean;
    lawyerConfirmedAt: string | null;
    citizenConfirmed: boolean;
    citizenConfirmedAt: string | null;
    mutuallyConfirmed: boolean;
    isDisputed: boolean;
    disputeReason: string | null;
  };
  segments: Array<{
    started_at: string;
    ended_at: string | null;
    duration_seconds: number;
  }>;
  presenceEvents: Array<{
    id: string;
    event_type: string;
    participant_role: string;
    occurred_at: string;
  }>;
}

function formatSecondsHuman(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

function formatSubjectTitle(subject?: string | null, category?: string | null): string {
  const trimmed = (subject || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "none" || trimmed.toLowerCase() === "n/a") {
    return category ? `${category} Consultation` : "Legal Consultation Session";
  }
  return trimmed;
}

export function AppointmentManagementDialog({
  appointment,
}: {
  appointment: AppointmentDetailsRecord;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [settling, setSettling] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const [liveReport, setLiveReport] = useState<LiveReportSummary | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const fetchLiveReport = useCallback(async () => {
    if (appointment.consultation_type !== "video") return;
    setLoadingReport(true);
    try {
      const res = await fetch(`/api/consultations/${appointment.id}/report`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setLiveReport(data);
      }
    } catch {
      // Fallback to props session_info
    } finally {
      setLoadingReport(false);
    }
  }, [appointment.id, appointment.consultation_type]);

  useEffect(() => {
    if (open && appointment.consultation_type === "video") {
      fetchLiveReport();
    }
  }, [open, appointment.consultation_type, fetchLiveReport]);

  const handleCancel = async () => {
    if (!cancelReason.trim()) {
      setError("Please specify a cancellation reason for the citizen and lawyer.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await adminCancelAppointmentAction(appointment.id, cancelReason);
      setOpen(false);
      setShowCancelConfirm(false);
      setCancelReason("");
    } catch (err) {
      setError(getErrorMessage(err) || "Failed to cancel appointment.");
    } finally {
      setLoading(false);
    }
  };

  const handleSettlePayout = async () => {
    setSettling(true);
    setError(null);
    try {
      const res = await adminSettleAppointmentAction(appointment.id);
      setSuccessMsg(
        `Advocate payout transferred successfully (Ref: ${res.payoutRef}).`
      );
      setTimeout(() => {
        setOpen(false);
      }, 1500);
    } catch (err) {
      setError(getErrorMessage(err) || "Failed to process settlement payout.");
    } finally {
      setSettling(false);
    }
  };

  const handleAdminMarkCompleted = async () => {
    setResolving(true);
    setError(null);
    try {
      const targetId = liveReport?.consultationId || appointment.id;
      const res = await fetch(`/api/consultations/${targetId}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_resolve",
          resolution: "completed",
          reason: "Verified and marked completed by Administrator",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to complete consultation");
      }
      setSuccessMsg("Consultation verified and marked as Completed.");
      await fetchLiveReport();
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err) || "Failed to mark consultation completed.");
    } finally {
      setResolving(false);
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case "confirmed":
        return <Badge className="bg-[#0CA275] text-white text-[10px]">Confirmed</Badge>;
      case "pending":
        return (
          <Badge className="bg-amber-500 text-white text-[10px]">
            Pending Approval
          </Badge>
        );
      case "completed":
        return <Badge className="bg-blue-600 text-white text-[10px]">Completed</Badge>;
      case "cancelled":
        return <Badge className="bg-slate-500 text-white text-[10px]">Cancelled</Badge>;
      case "rejected":
        return <Badge className="bg-rose-600 text-white text-[10px]">Rejected</Badge>;
      default:
        return (
          <Badge variant="outline" className="text-[10px] capitalize">
            {s}
          </Badge>
        );
    }
  };

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case "video":
        return <Video className="size-3.5 text-blue-600" />;
      case "phone":
        return <Phone className="size-3.5 text-[#0CA275]" />;
      default:
        return <Building2 className="size-3.5 text-slate-600" />;
    }
  };

  const isPhysical = appointment.consultation_type === "in_person";
  const isVideo = appointment.consultation_type === "video";

  const verifiedDurationSeconds =
    liveReport?.actualVerifiedDurationSeconds ??
    appointment.session_info?.total_duration_seconds ??
    appointment.session_info?.actual_duration_seconds ??
    0;

  const sessionStatus =
    liveReport?.status || appointment.session_info?.status || "pending";

  const sessionStartedAt =
    liveReport?.startedAt ||
    appointment.session_info?.started_at ||
    appointment.session_info?.session_started_at ||
    null;

  const sessionEndedAt =
    liveReport?.endedAt ||
    appointment.session_info?.ended_at ||
    appointment.session_info?.session_ended_at ||
    null;

  const lawyerConfirmed =
    liveReport?.verification?.lawyerConfirmed ??
    Boolean(appointment.session_info?.lawyer_confirmed_at);

  const citizenConfirmed =
    liveReport?.verification?.citizenConfirmed ??
    Boolean(appointment.session_info?.citizen_confirmed_at);

  const presenceEventsCount =
    liveReport?.presenceEvents?.length ?? appointment.join_events_count ?? 0;

  const segmentsCount = liveReport?.segments?.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="text-xs h-7 border-slate-200">
          Inspect Details
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-8 border-b border-slate-100 pb-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {getStatusBadge(appointment.status)}
              <Badge
                variant="outline"
                className={`text-[10px] capitalize font-semibold ${
                  appointment.payment_status === "paid"
                    ? "bg-[#ECFDF5] text-[#0CA275] border-[#0CA275]/30"
                    : appointment.payment_status === "waived"
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                Payment: {appointment.payment_status || "Unpaid"}
              </Badge>
              {appointment.settlement_status && (
                <Badge
                  variant="outline"
                  className="text-[10px] uppercase font-mono bg-slate-50 text-slate-700"
                >
                  Settlement: {appointment.settlement_status}
                </Badge>
              )}
              {appointment.legal_category && (
                <Badge
                  variant="outline"
                  className="text-[10px] border-navy/20 text-[#0A2843] bg-slate-50"
                >
                  {appointment.legal_category}
                </Badge>
              )}
              {appointment.status === "completed" && (
                <Badge
                  variant="outline"
                  className={
                    appointment.rating_submitted
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                      : "bg-amber-50 text-amber-700 border-amber-200 text-[10px]"
                  }
                >
                  <Star className="size-2.5 mr-1" />
                  {appointment.rating_submitted ? "Rated" : "Rating Pending"}
                </Badge>
              )}
            </div>
            <span className="text-[11px] text-slate-400 font-mono bg-slate-100 px-2 py-0.5 rounded">
              Ref #{appointment.id.slice(0, 8)}
            </span>
          </div>

          <DialogTitle className="font-heading text-lg font-bold text-[#0A2843] pt-1.5">
            {formatSubjectTitle(appointment.subject, appointment.legal_category)}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 flex flex-wrap items-center gap-3 pt-0.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <Calendar className="size-3.5 text-[#0CA275]" />
              {appointment.appointment_date}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <Clock className="size-3.5 text-[#0CA275]" />
              {formatTimeRange12h(appointment.start_time, appointment.end_time)} (
              {appointment.duration_minutes || 60} mins scheduled)
            </span>
            <span className="inline-flex items-center gap-1 font-semibold capitalize text-slate-800">
              {getModeIcon(appointment.consultation_type)}
              {appointment.consultation_type.replace("_", " ")}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1 text-xs">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertTriangle className="size-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Citizen and Lawyer Participant Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
              <span className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <User className="size-3.5 text-[#0CA275]" /> Citizen Client
              </span>
              <p className="font-heading font-bold text-sm text-[#0A2843] truncate">
                {appointment.citizen?.full_name || "Citizen"}
              </p>
              <p className="text-[11px] text-slate-600 truncate">
                {appointment.citizen?.email || "—"}
              </p>
              {appointment.citizen?.phone && (
                <p className="text-[11px] text-slate-500 font-mono">
                  {appointment.citizen.phone}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
              <span className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Scale className="size-3.5 text-[#0CA275]" /> Assigned Advocate
              </span>
              <p className="font-heading font-bold text-sm text-[#0A2843] truncate">
                {appointment.lawyer?.full_name || "Advocate"}
              </p>
              <p className="text-[11px] text-slate-600 truncate">
                {appointment.lawyer?.email || "—"}
              </p>
              <p className="text-[11px] text-slate-500">
                {appointment.lawyer?.city || "Pakistan"}
              </p>
            </div>
          </div>

          {/* LiveKit Video Consultation & Server-Verified Telemetry Panel */}
          {isVideo && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/30 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-blue-200/70 pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-[#0A2843] text-white shrink-0">
                    <Video className="size-4 text-[#10B981]" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-heading text-xs font-bold text-[#0A2843]">
                        LiveKit Video Consultation Telemetry
                      </h4>
                      <Badge
                        variant="outline"
                        className="text-[10px] capitalize bg-white border-blue-200 text-[#0A2843] font-semibold"
                      >
                        {sessionStatus.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono truncate max-w-xs sm:max-w-sm">
                      Room: {liveReport?.roomName || `legalease-consultation-${appointment.id.slice(0, 8)}…`}
                    </p>
                  </div>
                </div>

                <Button
                  asChild
                  size="sm"
                  className="h-8 bg-[#0A2843] hover:bg-[#0A2843]/90 text-white text-xs font-semibold shrink-0"
                >
                  <Link href={`/admin/appointments/${appointment.id}/report`}>
                    <Activity className="mr-1.5 size-3.5 text-[#10B981]" />
                    Full Verification Report
                    <ExternalLink className="ml-1.5 size-3" />
                  </Link>
                </Button>
              </div>

              {/* Telemetry Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
                    Verified Overlap
                  </span>
                  <span className="font-heading text-sm font-bold text-[#0CA275]">
                    {loadingReport ? "Syncing…" : formatSecondsHuman(verifiedDurationSeconds)}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    of {appointment.duration_minutes || 60}m booked
                  </span>
                </div>

                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
                    Overlap Segments
                  </span>
                  <span className="font-heading text-sm font-bold text-[#0A2843]">
                    {segmentsCount} intervals
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    {presenceEventsCount} presence events
                  </span>
                </div>

                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
                    Advocate Confirm
                  </span>
                  <span
                    className={`font-heading text-xs font-bold ${
                      lawyerConfirmed ? "text-emerald-700" : "text-amber-600"
                    }`}
                  >
                    {lawyerConfirmed ? "Confirmed ✓" : "Pending"}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    Two-sided verification
                  </span>
                </div>

                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
                    Citizen Confirm
                  </span>
                  <span
                    className={`font-heading text-xs font-bold ${
                      citizenConfirmed ? "text-emerald-700" : "text-amber-600"
                    }`}
                  >
                    {citizenConfirmed ? "Confirmed ✓" : "Pending"}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    Two-sided verification
                  </span>
                </div>
              </div>

              {/* Timestamps & Admin Quick Verification Action */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
                <div className="space-y-0.5">
                  <p>
                    <strong>Started:</strong>{" "}
                    {sessionStartedAt
                      ? new Date(sessionStartedAt).toLocaleString()
                      : "Waiting for both participants to overlap"}
                  </p>
                  {sessionEndedAt && (
                    <p>
                      <strong>Ended:</strong> {new Date(sessionEndedAt).toLocaleString()}
                    </p>
                  )}
                </div>

                {appointment.status === "confirmed" &&
                  (sessionStatus === "awaiting_confirmation" ||
                    sessionStatus === "disputed" ||
                    verifiedDurationSeconds > 0) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={resolving}
                      onClick={handleAdminMarkCompleted}
                      className="h-7 text-[11px] border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 shrink-0"
                    >
                      {resolving ? (
                        <>
                          <Loader2 className="mr-1 size-3 animate-spin" />
                          Completing…
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="mr-1 size-3.5 text-emerald-600" />
                          Verify & Mark Completed
                        </>
                      )}
                    </Button>
                  )}
              </div>
            </div>
          )}

          {/* Citizen Inquiry Description */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
            <span className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="size-3.5 text-slate-400" />
              Citizen Matter Description
            </span>
            <p className="text-slate-700 text-xs leading-relaxed">
              {appointment.description && appointment.description.trim()
                ? appointment.description
                : "No additional matter description was provided at booking."}
            </p>
          </div>

          {/* Completion Info */}
          {appointment.completed_at && (
            <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3.5 text-slate-700 space-y-1">
              <span className="font-semibold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-emerald-600" />
                Consultation Completion Record
              </span>
              <p className="text-[11px] text-slate-600">
                Completed at{" "}
                {new Date(appointment.completed_at).toLocaleString("en-PK")} by{" "}
                <strong className="capitalize">
                  {appointment.completed_by || "lawyer"}
                </strong>
                .
              </p>
              {appointment.early_completion_reason && (
                <p className="text-[11px] text-slate-700 bg-white p-2 rounded border border-emerald-100 mt-1">
                  <strong>Completion Note:</strong>{" "}
                  {appointment.early_completion_reason}
                </p>
              )}
            </div>
          )}

          {/* Financial Breakdown & Commission Snapshot */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
            <span className="font-semibold text-slate-800 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
              <CreditCard className="size-3.5 text-[#0CA275]" />
              Financial Breakdown & Escrow Snapshot
            </span>
            {isPhysical ? (
              <div className="rounded-lg bg-blue-50/60 border border-blue-200 p-2.5 text-blue-900 text-xs font-medium">
                Physical chamber consultation booking is 100% free. No online consultation fee
                or LegalEase platform commission applies.
              </div>
            ) : (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-slate-600">
                  <span>Base Advocate Consultation Fee</span>
                  <span className="font-medium text-slate-800">
                    {formatRate(appointment.consultation_fee)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>LegalEase Platform Service Fee (10%)</span>
                  <span className="font-medium text-[#0CA275]">
                    + {formatRate(appointment.platform_fee ?? 0)}
                  </span>
                </div>
                {(appointment.tax_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax Amount</span>
                    <span className="font-medium text-slate-800">
                      + {formatRate(appointment.tax_amount ?? 0)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
                  <span>Total Escrow Paid by Citizen</span>
                  <span className="text-[#0A2843] font-bold text-sm">
                    {formatRate(
                      appointment.total_amount ||
                        appointment.consultation_fee + (appointment.platform_fee ?? 0)
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600 pt-0.5">
                  <span>Advocate Net Receivable Payout</span>
                  <span className="font-bold text-emerald-700">
                    {formatRate(
                      appointment.lawyer_receivable || appointment.consultation_fee
                    )}
                  </span>
                </div>

                {appointment.stripe_session_id && (
                  <div className="pt-2 border-t border-slate-200/70 space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                      Stripe Sandbox Escrow Reference
                    </span>
                    <div className="font-mono text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 break-all">
                      {appointment.stripe_session_id}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Settlement Action Button if eligible */}
          {appointment.status === "completed" &&
            appointment.settlement_status === "eligible" &&
            !isPhysical && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-heading font-bold text-emerald-950 text-xs">
                      Eligible for Commission Settlement Payout
                    </h4>
                    <p className="text-[11px] text-emerald-800">
                      Advocate Net Share:{" "}
                      <strong>{formatRate(appointment.lawyer_receivable ?? 0)}</strong>{" "}
                      (Platform commission retained: {formatRate(appointment.platform_fee ?? 0)})
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={handleSettlePayout}
                    disabled={settling}
                    className="bg-[#0CA275] hover:bg-[#0CA275]/90 text-white text-xs font-semibold h-8 shrink-0"
                  >
                    {settling ? (
                      <>
                        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                        Settling…
                      </>
                    ) : (
                      <>
                        <DollarSign className="mr-1 size-3.5" />
                        Authorize Transfer
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

          {/* Administrative Cancellation Section */}
          {appointment.status !== "cancelled" &&
            appointment.status !== "completed" && (
              <div className="space-y-2 pt-1">
                {!showCancelConfirm ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowCancelConfirm(true)}
                    className="w-full text-rose-600 border-rose-200 hover:bg-rose-50 text-xs h-8"
                  >
                    <XCircle className="size-3.5 mr-1.5" />
                    Administrative Cancellation
                  </Button>
                ) : (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-rose-800 font-semibold">
                      <AlertTriangle className="size-4 text-rose-600" />
                      Confirm Consultation Cancellation
                    </div>
                    <Label htmlFor="cancelReason" className="text-[11px] text-slate-700">
                      Mandatory Cancellation Reason (Sent to both Citizen and Advocate)
                    </Label>
                    <Textarea
                      id="cancelReason"
                      rows={2}
                      placeholder="e.g. Cancelled due to advocate schedule emergency or scheduling conflict."
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="text-xs bg-white"
                    />
                    <div className="flex justify-end gap-2 pt-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowCancelConfirm(false)}
                        className="text-xs h-7"
                      >
                        Dismiss
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={loading || !cancelReason.trim()}
                        onClick={handleCancel}
                        className="text-xs h-7"
                      >
                        {loading ? "Cancelling..." : "Confirm Cancellation"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
        </div>

        <DialogFooter>
          {isVideo && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="text-xs border-[#0CA275]/40 text-[#0CA275] hover:bg-[#ECFDF5] sm:mr-auto"
            >
              <Link href={`/admin/appointments/${appointment.id}/report`}>
                Open Full Verification & Dispute Console
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
            className="text-xs"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
