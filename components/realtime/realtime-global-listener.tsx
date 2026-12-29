"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

interface RealtimeGlobalListenerProps {
  userId?: string;
  role?: string;
  enabled?: boolean;
}

/**
 * Serverless-safe multi-table live sync listener.
 * Polls `/api/realtime/poll` every 4s while the tab is visible (plus immediately
 * on tab visibility/focus) and calls `router.refresh()` + dispatches a
 * `legalease:realtime_update` event the instant any appointment, payment,
 * message, verification, review, document, ticket, or notification changes.
 */
export function RealtimeGlobalListener({
  userId,
  enabled = true,
}: RealtimeGlobalListenerProps) {
  const router = useRouter();
  const lastVersionRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled || !userId || typeof window === "undefined") return;

    let cancelled = false;

    const checkUpdates = async () => {
      if (cancelled || inFlightRef.current || document.visibilityState !== "visible") return;
      inFlightRef.current = true;
      try {
        const res = await fetch("/api/realtime/poll", {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          unreadNotifications?: number;
          latestNotificationAt?: string | null;
          version?: string;
        };

        const nextVersion =
          data.version ??
          `${data.unreadNotifications ?? 0}|${data.latestNotificationAt ?? ""}`;

        const initialized = lastVersionRef.current !== null;
        const changed = initialized && nextVersion !== lastVersionRef.current;

        lastVersionRef.current = nextVersion;

        if (changed) {
          router.refresh();
          window.dispatchEvent(
            new CustomEvent("legalease:realtime_update", {
              detail: {
                table: "all",
                eventType: "UPDATE",
                unreadNotifications: data.unreadNotifications ?? 0,
              },
            })
          );
        }
      } catch {
        // Non-fatal background sync
      } finally {
        inFlightRef.current = false;
      }
    };

    // Establish baseline immediately on mount so the very first DB change triggers live refresh
    void checkUpdates();

    const onVisibleOrFocus = () => {
      if (document.visibilityState === "visible") {
        void checkUpdates();
      }
    };

    const timer = window.setInterval(checkUpdates, 4_000);
    document.addEventListener("visibilitychange", onVisibleOrFocus);
    window.addEventListener("focus", onVisibleOrFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibleOrFocus);
      window.removeEventListener("focus", onVisibleOrFocus);
    };
  }, [router, userId, enabled]);

  return null;
}
