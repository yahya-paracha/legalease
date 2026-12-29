"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle, Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/errors";

export function ConsultationDisputeResolver({
  consultationId,
  currentStatus,
  currentDisputeReason,
}: {
  consultationId: string;
  currentStatus: string;
  currentDisputeReason?: string | null;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleResolve = async (resolution: "completed" | "cancelled") => {
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/consultations/${consultationId}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_resolve",
          resolution,
          reason: notes.trim() || `Admin resolved consultation as ${resolution}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to resolve consultation");
      }
      setFeedback(`Consultation marked as ${resolution.toUpperCase()} and logged to Admin Audit Trail.`);
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err) || "Resolution failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-5 space-y-4">
      <div className="flex items-start gap-3">
        <ShieldAlert className="size-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="font-heading text-sm font-bold text-[#0A2843]">
            Administrative Dispute & Verification Resolution
          </h3>
          <p className="text-xs text-slate-600">
            Current Session Status: <strong className="uppercase">{currentStatus.replace(/_/g, " ")}</strong>.
            {currentDisputeReason && (
              <>
                {" "}Reported Dispute Reason: <em>&ldquo;{currentDisputeReason}&rdquo;</em>
              </>
            )}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-700 block">
          Admin Investigation Finding / Resolution Note
        </label>
        <Textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Document findings based on verified overlapping connection intervals and presence logs..."
          className="bg-white text-xs"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          disabled={loading}
          onClick={() => handleResolve("completed")}
          className="bg-[#0CA275] hover:bg-[#0CA275]/90 text-white text-xs font-semibold"
        >
          {loading ? (
            <Loader2 className="mr-1.5 size-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="mr-1.5 size-3.5" />
          )}
          Approve & Mark Consultation Completed
        </Button>

        <Button
          size="sm"
          variant="destructive"
          disabled={loading}
          onClick={() => handleResolve("cancelled")}
          className="text-xs font-semibold"
        >
          {loading ? (
            <Loader2 className="mr-1.5 size-3.5 animate-spin" />
          ) : (
            <XCircle className="mr-1.5 size-3.5" />
          )}
          Uphold Dispute & Cancel Consultation
        </Button>
      </div>
    </div>
  );
}
