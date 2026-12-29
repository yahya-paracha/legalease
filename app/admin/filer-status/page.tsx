import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthState } from "@/lib/auth/profile";
import {
  getAtlDashboardData,
  listAdminTaxpayerRecords,
} from "@/lib/services/atl-sync";
import { AdminAtlWorkspace } from "@/components/admin/admin-atl-workspace";

export const metadata: Metadata = {
  title: "FBR Individual ATL & CNIC Verification | Admin Portal",
  description:
    "Synchronize official FBR Active Taxpayers List (13-digit individual CNICs), verify taxpayers, and audit sync logs.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function AdminFilerStatusPage() {
  const { user, profile } = await getAuthState();
  if (!user || !profile || profile.role !== "admin") {
    redirect("/");
  }

  const [atlData, initialRecords] = await Promise.all([
    getAtlDashboardData(),
    listAdminTaxpayerRecords({ page: 1, pageSize: 25 }),
  ]);

  return (
    <AdminAtlWorkspace
      initialMetadata={atlData.metadata}
      initialLogs={atlData.logs}
      initialRecords={initialRecords}
    />
  );
}
