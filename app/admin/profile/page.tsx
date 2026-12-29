import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText, Settings, ShieldCheck } from "lucide-react";
import { getAuthState } from "@/lib/auth/profile";
import { createClient } from "@/lib/db/server";
import { AdminProfileForm } from "@/components/admin/admin-profile-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Admin Profile | LegalEase Admin Portal",
  description: "Manage administrator account details, security password, and recent audit activity.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

interface AuditRow {
  id: string;
  action: string;
  entity_type: string;
  created_at: string;
}

export default async function AdminProfilePage() {
  const { user, profile } = await getAuthState();
  if (!user || !profile || profile.role !== "admin") {
    redirect("/");
  }

  let recentActions: AuditRow[] = [];
  const supabase = await createClient();
  if (supabase) {
    const { data } = await supabase
      .from("admin_audit_logs")
      .select("id, action, entity_type, created_at")
      .eq("admin_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5);
    recentActions = (data ?? []) as AuditRow[];
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-heading text-2xl font-bold text-navy flex items-center gap-2">
            <ShieldCheck className="size-6 text-teal" />
            Administrator Profile
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage your administrator identity, portal credentials, and recent administrative activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="text-xs">
            <Link href="/admin/settings">
              <Settings className="size-3.5 mr-1.5 text-slate-600" />
              Platform Settings
            </Link>
          </Button>
        </div>
      </div>

      {/* Profile & Password Forms */}
      <AdminProfileForm initialProfile={profile} />

      {/* Recent Admin Audit Trail */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="font-heading text-base text-navy flex items-center gap-2">
                <FileText className="size-4 text-teal" />
                Recent Administrative Activity
              </CardTitle>
              <CardDescription className="text-xs">
                Latest actions recorded under your administrator account.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="text-xs h-8">
              <Link href="/admin/audit-logs">View Full Audit Trail</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {recentActions.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No administrative audit entries recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentActions.map((row) => (
                <div
                  key={row.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                      {row.entity_type}
                    </Badge>
                    <span className="font-medium text-navy truncate">
                      {row.action.replace(/_/g, " ")}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {new Date(row.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
