import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { runFbrAtlSyncWithRetry } from "@/lib/services/atl-sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Persistent 7-day scheduled FBR ATL synchronization endpoint.
 * Triggered automatically every Sunday at 02:00 AM Asia/Karachi (21:00 UTC)
 * via vercel.json crons, or manually by an authenticated administrator.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const isVercelCron = request.headers.get("x-vercel-cron") === "1";

  let authorized = false;
  let triggeredBy = "scheduler";

  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    authorized = true;
  } else if (isVercelCron && !cronSecret) {
    authorized = true;
  } else {
    const { user, profile } = await getAuthState();
    if (user && profile?.role === "admin") {
      authorized = true;
      triggeredBy = `admin:${user.id}`;
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runFbrAtlSyncWithRetry({
    triggeredBy,
    maxAttempts: 3,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
