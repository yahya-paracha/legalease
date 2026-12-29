import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import {
  listAdminTaxpayerRecords,
  lookupTaxpayerStatus,
} from "@/lib/services/atl-sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const { user, profile } = await getAuthState();
  if (!user || !profile || profile.role !== "admin") {
    return NextResponse.json(
      { error: "Admin authorization required." },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode");

    // Exact CNIC / NTN lookup (same authoritative engine as Citizen Dashboard)
    if (mode === "lookup") {
      const cnic = (searchParams.get("cnic") ?? "").trim();
      if (!cnic) {
        return NextResponse.json(
          { error: "Please provide a 13-digit CNIC or 7–15 digit NTN." },
          { status: 400 }
        );
      }
      const lookup = await lookupTaxpayerStatus(cnic);
      return NextResponse.json({ ok: true, lookup });
    }

    const query = searchParams.get("q") ?? "";
    const status = searchParams.get("status") ?? "ALL";
    const type = searchParams.get("type") ?? "ALL";
    const page = Number(searchParams.get("page") ?? "1") || 1;
    const pageSize = Number(searchParams.get("pageSize") ?? "25") || 25;

    const data = await listAdminTaxpayerRecords({
      query,
      status,
      type,
      page,
      pageSize,
    });

    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load ATL records.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
