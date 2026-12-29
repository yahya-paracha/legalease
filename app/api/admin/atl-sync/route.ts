import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import {
  getAtlDashboardData,
  runFbrAtlSyncWithRetry,
} from "@/lib/services/atl-sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

async function requireAdmin() {
  const { user, profile } = await getAuthState();
  if (!user || !profile || profile.role !== "admin") {
    return null;
  }
  return { user, profile };
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }

  try {
    const data = await getAtlDashboardData();
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load ATL sync status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { force?: boolean };
    const result = await runFbrAtlSyncWithRetry({
      triggeredBy: `admin:${admin.user.id}`,
      force: Boolean(body?.force),
      maxAttempts: 2,
    });
    const dashboard = await getAtlDashboardData();
    return NextResponse.json({ result, ...dashboard }, { status: result.ok ? 200 : 502 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to run ATL sync.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
