"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  ExternalLink,
  HelpCircle,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import type {
  AdminTaxpayerListResult,
  AtlSyncLogRow,
  AtlSyncMetadataRow,
  TaxpayerLookupResult,
} from "@/lib/services/atl-sync";
import { VERIFIED_NON_FILER_GUIDANCE } from "@/lib/constants/filer-guidance";
import {
  formatCnicOrNtn,
  validateCnicOrNtn,
} from "@/lib/validation/field-constraints";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface AdminAtlWorkspaceProps {
  initialMetadata: AtlSyncMetadataRow;
  initialLogs: AtlSyncLogRow[];
  initialRecords: AdminTaxpayerListResult;
}

function formatPkt(iso: string | null): string {
  if (!iso) return "—";
  try {
    return (
      new Intl.DateTimeFormat("en-PK", {
        timeZone: "Asia/Karachi",
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(iso)) + " PKT"
    );
  } catch {
    return iso;
  }
}

function formatCnicDisplay(id: string): string {
  const digits = id.replace(/[^0-9]/g, "");
  if (digits.length === 13) {
    return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
  }
  return id;
}

function formatDuration(start: string, end: string | null): string {
  if (!end) return "Running…";
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m ${rem}s`;
}

export function AdminAtlWorkspace({
  initialMetadata,
  initialLogs,
  initialRecords,
}: AdminAtlWorkspaceProps) {
  // ── Sync & Logs State ──────────────────────────────────────────────────────
  const [metadata, setMetadata] = useState<AtlSyncMetadataRow>(initialMetadata);
  const [logs, setLogs] = useState<AtlSyncLogRow[]>(initialLogs);
  const [syncing, setSyncing] = useState(
    initialMetadata.sync_status === "IN_PROGRESS"
  );
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // ── CNIC Instant Lookup State ──────────────────────────────────────────────
  const [cnicInput, setCnicInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<TaxpayerLookupResult | null>(
    null
  );

  // ── All Individual Records Table State ─────────────────────────────────────
  const [recordsData, setRecordsData] =
    useState<AdminTaxpayerListResult>(initialRecords);
  const [tableSearch, setTableSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(initialRecords.page);
  const [pageSize, setPageSize] = useState(initialRecords.pageSize);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);

  const loadRecords = useCallback(
    async (opts: {
      q: string;
      status: string;
      page: number;
      pageSize: number;
    }) => {
      setTableLoading(true);
      setTableError(null);
      try {
        const params = new URLSearchParams({
          q: opts.q,
          status: opts.status,
          page: String(opts.page),
          pageSize: String(opts.pageSize),
        });
        const res = await fetch(`/api/admin/atl-records?${params.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Failed to load individual ATL records.");
        }
        setRecordsData({
          records: json.records,
          total: json.total,
          page: json.page,
          pageSize: json.pageSize,
          totalPages: json.totalPages,
          cnicCount: json.cnicCount,
          ntnCount: json.ntnCount,
        });
      } catch (err) {
        setTableError(
          err instanceof Error ? err.message : "Failed to load ATL records."
        );
      } finally {
        setTableLoading(false);
      }
    },
    []
  );

  const refreshDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch("/api/admin/atl-sync", { cache: "no-store" });
        const json = await res.json();
        if (res.ok && json.metadata) {
          setMetadata(json.metadata);
          setLogs(json.logs || []);
          setSyncing(json.metadata.sync_status === "IN_PROGRESS");
        }
        await loadRecords({
          q: tableSearch,
          status: statusFilter,
          page,
          pageSize,
        });
      } catch {
        // ignore silent poll errors
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [loadRecords, page, pageSize, statusFilter, tableSearch]
  );

  // Auto-poll live progress while a sync is IN_PROGRESS
  useEffect(() => {
    if (!syncing) return;
    const timer = setInterval(() => {
      void refreshDashboard(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [syncing, refreshDashboard]);

  async function handleSync(force: boolean) {
    setSyncing(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/atl-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const json = await res.json();
      if (json.metadata) setMetadata(json.metadata);
      if (json.logs) setLogs(json.logs);

      if (!res.ok || !json.result?.ok) {
        throw new Error(
          json.result?.error || json.error || "FBR ATL sync failed."
        );
      }

      setBanner({
        type: "success",
        text: json.result.skippedDuplicate
          ? "Individual FBR ATL dataset is already up to date."
          : `Synced ${json.result.totalProcessed.toLocaleString()} individual CNICs (${json.result.totalInserted.toLocaleString()} inserted, ${json.result.totalUpdated.toLocaleString()} updated).`,
      });
      await loadRecords({ q: "", status: "ALL", page: 1, pageSize });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Synchronization failed.",
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleCnicLookup(e: React.FormEvent) {
    e.preventDefault();
    const err = validateCnicOrNtn(cnicInput, true);
    if (err) {
      setLookupError(err);
      return;
    }

    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);

    try {
      const res = await fetch(
        `/api/admin/atl-records?mode=lookup&cnic=${encodeURIComponent(
          cnicInput.trim()
        )}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not verify CNIC.");
      }
      setLookupResult(json.lookup);
    } catch (e2) {
      setLookupError(
        e2 instanceof Error ? e2.message : "Lookup failed. Please try again."
      );
    } finally {
      setLookupLoading(false);
    }
  }

  const latestLog = logs[0] ?? null;

  const statusPill = (() => {
    switch (metadata.sync_status) {
      case "SUCCESS":
        return (
          <Badge className="gap-1 border-emerald-300 bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="size-3" /> Healthy
          </Badge>
        );
      case "IN_PROGRESS":
        return (
          <Badge className="gap-1 border-blue-300 bg-blue-100 text-blue-800">
            <Loader2 className="size-3 animate-spin" /> Syncing
          </Badge>
        );
      case "FAILED":
        return (
          <Badge className="gap-1 border-rose-300 bg-rose-100 text-rose-800">
            <XCircle className="size-3" /> Last Run Failed
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="gap-1 border-white/30 text-white">
            <Clock className="size-3" /> Idle
          </Badge>
        );
    }
  })();

  return (
    <div className="space-y-6">
      {/* 1. Clean Navy Command Header */}
      <Card className="overflow-hidden border-navy/15 bg-gradient-to-br from-navy via-navy to-slate-900 text-white">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-teal/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                  <ShieldCheck className="size-3.5" /> Official FBR Individual
                  ATL (13-Digit CNICs Only)
                </span>
                {statusPill}
              </div>
              <h1 className="font-heading text-xl font-bold tracking-tight sm:text-2xl">
                FBR Active Taxpayers List (ATL) — Individual CNIC Registry
              </h1>
              <p className="max-w-2xl text-xs text-slate-300 sm:text-sm">
                Synchronizes individual 13-digit CNIC taxpayers from the
                official FBR ATL dataset (excluding company/AOP NTNs), provides
                instant CNIC verification, and tracks full sync audit logs.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void refreshDashboard(false)}
                disabled={refreshing}
                className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                <RefreshCw
                  className={`mr-1.5 size-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
              <Button
                size="sm"
                onClick={() => void handleSync(true)}
                disabled={syncing}
                className="bg-teal font-semibold text-white hover:bg-teal-hover"
              >
                {syncing ? (
                  <>
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    Syncing Individual CNICs...
                  </>
                ) : (
                  <>
                    <Database className="mr-1.5 size-3.5" />
                    Sync Individual CNICs
                  </>
                )}
              </Button>
            </div>
          </div>

          {banner && (
            <div
              className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                banner.type === "success"
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-100"
                  : "border-rose-400/40 bg-rose-500/15 text-rose-100"
              }`}
            >
              {banner.type === "success" ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
              ) : (
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-300" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          {syncing && latestLog?.error_message && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs text-emerald-200">
              <Loader2 className="size-3.5 shrink-0 animate-spin" />
              <span>{latestLog.error_message}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-muted-foreground">
              <span>Individual Active Filers</span>
              <UserCheck className="size-4 text-emerald-600" />
            </div>
            <p className="mt-2 font-heading text-2xl font-bold text-navy">
              {recordsData.cnicCount.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Verified 13-digit CNICs in PostgreSQL
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-muted-foreground">
              <span>Last Successful Sync</span>
              <Clock className="size-4 text-teal" />
            </div>
            <p className="mt-2 font-heading text-sm font-bold text-navy">
              {formatPkt(metadata.last_successful_sync)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              FBR Update: {formatPkt(metadata.latest_source_update)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-muted-foreground">
              <span>Next Scheduled Sync</span>
              <CalendarClock className="size-4 text-navy" />
            </div>
            <p className="mt-2 font-heading text-sm font-bold text-navy">
              {formatPkt(metadata.next_scheduled_sync)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              7-day automatic FBR ATL refresh
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-muted-foreground">
              <span>Total Sync Runs Logged</span>
              <History className="size-4 text-amber-600" />
            </div>
            <p className="mt-2 font-heading text-2xl font-bold text-navy">
              {logs.length}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Latest: {latestLog ? latestLog.status : "None"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. Three Clean Tabs: CNIC Lookup | All Individual Records | Sync Logs */}
      <Tabs defaultValue="lookup" className="space-y-4">
        <TabsList className="border border-slate-200 bg-slate-100 p-1">
          <TabsTrigger value="lookup" className="gap-1.5 text-xs">
            <Search className="size-3.5" />
            CNIC Verification
          </TabsTrigger>
          <TabsTrigger value="records" className="gap-1.5 text-xs">
            <Database className="size-3.5" />
            All Individual Records ({recordsData.cnicCount.toLocaleString()})
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5 text-xs">
            <History className="size-3.5" />
            Sync Logs ({logs.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Instant 13-Digit CNIC Verification */}
        <TabsContent value="lookup" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="font-heading text-lg text-navy">
                Verify Individual Taxpayer by 13-Digit CNIC
              </CardTitle>
              <CardDescription className="text-xs">
                Exact-match lookup against the Individual FBR ATL database. If a
                CNIC is not found, the official 5-step FBR Iris registration
                guide is shown automatically.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={handleCnicLookup}
                className="flex flex-col gap-3 sm:flex-row sm:items-start"
              >
                <div className="relative flex-1">
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={cnicInput}
                    onChange={(e) => {
                      setCnicInput(formatCnicOrNtn(e.target.value, false));
                      setLookupError(null);
                    }}
                    placeholder="42101-1234567-1"
                    maxLength={15}
                    className="h-11 pr-10 font-mono text-sm"
                  />
                  <Search className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                </div>
                <Button
                  type="submit"
                  disabled={
                    lookupLoading ||
                    cnicInput.replace(/[^0-9]/g, "").length !== 13
                  }
                  className="h-11 bg-navy px-6 text-white hover:bg-navy/90"
                >
                  {lookupLoading ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      Checking...
                    </>
                  ) : (
                    <>
                      <Search className="mr-2 size-4 text-teal" />
                      Verify CNIC
                    </>
                  )}
                </Button>
              </form>

              {lookupError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  <AlertTriangle className="size-4 shrink-0 text-rose-500" />
                  <span>{lookupError}</span>
                </div>
              )}

              {lookupResult && (
                <div
                  className={`rounded-xl border-2 p-5 ${
                    lookupResult.taxStatus === "FILER"
                      ? "border-emerald-300 bg-emerald-50"
                      : "border-slate-300 bg-slate-50"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {lookupResult.taxStatus === "FILER" ? (
                        <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-600" />
                      ) : (
                        <HelpCircle className="mt-0.5 size-6 shrink-0 text-slate-500" />
                      )}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-heading text-base font-bold text-navy">
                            {lookupResult.taxStatus === "FILER"
                              ? "Active Individual Filer (FBR ATL)"
                              : "Not Found in Individual ATL List"}
                          </span>
                          <Badge variant="outline" className="font-mono text-xs">
                            {formatCnicDisplay(lookupResult.identifier)}
                          </Badge>
                          {lookupResult.taxYear && (
                            <Badge variant="outline" className="text-[10px]">
                              Tax Year {lookupResult.taxYear}
                            </Badge>
                          )}
                        </div>
                        {lookupResult.taxpayerName && (
                          <p className="text-sm font-semibold text-navy">
                            {lookupResult.taxpayerName}
                          </p>
                        )}
                        <p className="text-xs text-slate-600">
                          {lookupResult.statusNote}
                        </p>
                      </div>
                    </div>
                    <a
                      href={lookupResult.officialVerificationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-slate-100"
                    >
                      <span>Check on FBR Portal</span>
                      <ExternalLink className="size-3.5 text-teal" />
                    </a>
                  </div>

                  {lookupResult.taxStatus !== "FILER" && (
                    <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
                      <div className="flex items-center gap-2">
                        <BookOpen className="size-4 text-teal" />
                        <h3 className="font-heading text-sm font-bold text-navy">
                          {VERIFIED_NON_FILER_GUIDANCE.title}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600">
                        {VERIFIED_NON_FILER_GUIDANCE.summary}
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {VERIFIED_NON_FILER_GUIDANCE.steps.map((s) => (
                          <div
                            key={s.step}
                            className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs"
                          >
                            <p className="font-bold text-navy">
                              {s.step}. {s.title}
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                              {s.description}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="pt-1">
                        <a
                          href={VERIFIED_NON_FILER_GUIDANCE.portalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-xs font-semibold text-white hover:bg-navy/90"
                        >
                          <ExternalLink className="size-3.5 text-teal" />
                          Register &amp; File on FBR Iris (iris.fbr.gov.pk)
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: All Individual CNIC Records Table */}
        <TabsContent value="records">
          <Card>
            <CardHeader className="border-b border-border/70 pb-4">
              <CardTitle className="font-heading text-lg text-navy">
                All Synchronized Individual Taxpayers (13-Digit CNICs)
              </CardTitle>
              <CardDescription className="text-xs">
                Showing <strong>{recordsData.total.toLocaleString()}</strong>{" "}
                matching individual taxpayers. Company and AOP NTNs are excluded.
              </CardDescription>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setPage(1);
                  void loadRecords({
                    q: tableSearch,
                    status: statusFilter,
                    page: 1,
                    pageSize,
                  });
                }}
                className="mt-3 grid gap-2.5 sm:grid-cols-12"
              >
                <div className="relative sm:col-span-6">
                  <Input
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Search by 13-digit CNIC or Individual Name..."
                    className="h-9 pr-8 text-xs"
                  />
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStatusFilter(next);
                    setPage(1);
                    void loadRecords({
                      q: tableSearch,
                      status: next,
                      page: 1,
                      pageSize,
                    });
                  }}
                  className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 sm:col-span-2"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="FILER">Active Filer</option>
                  <option value="NON_FILER">Non-Filer</option>
                </select>

                <select
                  value={pageSize}
                  onChange={(e) => {
                    const nextSize = Number(e.target.value);
                    setPageSize(nextSize);
                    setPage(1);
                    void loadRecords({
                      q: tableSearch,
                      status: statusFilter,
                      page: 1,
                      pageSize: nextSize,
                    });
                  }}
                  className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 sm:col-span-2"
                >
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                </select>

                <Button
                  type="submit"
                  size="sm"
                  disabled={tableLoading}
                  className="h-9 bg-teal text-white hover:bg-teal-hover sm:col-span-2"
                >
                  {tableLoading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    "Search"
                  )}
                </Button>
              </form>
            </CardHeader>

            <CardContent className="p-0">
              {tableError && (
                <div className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {tableError}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">CNIC (13-Digit)</th>
                      <th className="px-4 py-3 font-semibold">Taxpayer Name</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Tax Year</th>
                      <th className="px-4 py-3 font-semibold">Source</th>
                      <th className="px-4 py-3 font-semibold">Last Verified</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tableLoading ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-12 text-center text-slate-500"
                        >
                          <Loader2 className="mx-auto mb-2 size-5 animate-spin text-teal" />
                          Loading individual CNIC records...
                        </td>
                      </tr>
                    ) : recordsData.records.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-12 text-center text-slate-500"
                        >
                          No individual CNIC records found. Click{" "}
                          <strong>Sync Individual CNICs</strong> above to import
                          records from the official FBR ATL file.
                        </td>
                      </tr>
                    ) : (
                      recordsData.records.map((rec) => (
                        <tr
                          key={rec.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-navy">
                            {formatCnicDisplay(rec.taxpayer_identifier)}
                          </td>
                          <td className="max-w-xs truncate px-4 py-2.5 font-medium text-slate-800">
                            {rec.taxpayer_name || "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5">
                            <Badge className="border-emerald-300 bg-emerald-100 text-[10px] text-emerald-800">
                              {rec.tax_status}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">
                            {rec.tax_year || "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                            {rec.source}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                            {formatPkt(rec.last_verified_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-600">
                <span>
                  Page <strong>{recordsData.page.toLocaleString()}</strong> of{" "}
                  <strong>{recordsData.totalPages.toLocaleString()}</strong> (
                  {recordsData.total.toLocaleString()} records)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={tableLoading || recordsData.page <= 1}
                    onClick={() => {
                      const next = recordsData.page - 1;
                      setPage(next);
                      void loadRecords({
                        q: tableSearch,
                        status: statusFilter,
                        page: next,
                        pageSize,
                      });
                    }}
                    className="h-8 px-2.5 text-xs"
                  >
                    <ChevronLeft className="mr-1 size-3.5" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      tableLoading || recordsData.page >= recordsData.totalPages
                    }
                    onClick={() => {
                      const next = recordsData.page + 1;
                      setPage(next);
                      void loadRecords({
                        q: tableSearch,
                        status: statusFilter,
                        page: next,
                        pageSize,
                      });
                    }}
                    className="h-8 px-2.5 text-xs"
                  >
                    Next
                    <ChevronRight className="ml-1 size-3.5" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: Structured Sync Audit Logs */}
        <TabsContent value="logs">
          <Card>
            <CardHeader className="border-b border-border/70 pb-4">
              <CardTitle className="font-heading text-lg text-navy">
                FBR ATL Synchronization Audit Logs
              </CardTitle>
              <CardDescription className="text-xs">
                Detailed run history showing rows scanned, individual CNICs
                processed, inserts/updates/removals, duration, and error
                diagnostics.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Started (PKT)</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Duration</th>
                      <th className="px-4 py-3 font-semibold">Scanned</th>
                      <th className="px-4 py-3 font-semibold">CNICs Synced</th>
                      <th className="px-4 py-3 font-semibold">+Ins / ~Upd / -Rem</th>
                      <th className="px-4 py-3 font-semibold">Notes / Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 text-center text-slate-500"
                        >
                          No synchronization runs logged yet.
                        </td>
                      </tr>
                    ) : (
                      logs.map((log) => (
                        <tr
                          key={log.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="whitespace-nowrap px-4 py-2.5 font-medium text-navy">
                            {formatPkt(log.started_at)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5">
                            {log.status === "SUCCESS" ? (
                              <Badge className="border-emerald-300 bg-emerald-100 text-[10px] text-emerald-800">
                                SUCCESS
                              </Badge>
                            ) : log.status === "IN_PROGRESS" ? (
                              <Badge className="border-blue-300 bg-blue-100 text-[10px] text-blue-800">
                                IN PROGRESS
                              </Badge>
                            ) : (
                              <Badge className="border-rose-300 bg-rose-100 text-[10px] text-rose-800">
                                FAILED
                              </Badge>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">
                            {formatDuration(log.started_at, log.completed_at)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700">
                            {log.total_downloaded.toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-navy">
                            {log.total_processed.toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-600">
                            +{log.total_inserted.toLocaleString()} / ~
                            {log.total_updated.toLocaleString()} / -
                            {log.total_removed.toLocaleString()}
                          </td>
                          <td className="max-w-xs truncate px-4 py-2.5 text-slate-500">
                            {log.error_message || "Completed cleanly"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
