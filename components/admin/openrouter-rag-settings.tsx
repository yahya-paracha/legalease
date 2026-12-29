"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  FileText,
  Key,
  Loader2,
  Play,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  saveOpenRouterRagSettingsAction,
  testOpenRouterRagConnectionAction,
} from "@/app/actions/rag-admin";
import type { RagDocumentSummary } from "@/lib/rag/service";

interface Props {
  initialSettings: {
    apiKeySource: "database" | "env" | "none";
    apiKeyPreview: string | null;
    modelId: string;
    updatedAt: string | null;
  };
  stats: {
    totalDocuments: number;
    totalChunks: number;
    totalPages: number;
    documents: RagDocumentSummary[];
  };
}

interface LawChunkItem {
  id: string;
  chunkIndex: number;
  pageNumber: number | null;
  sectionHeading: string | null;
  content: string;
}

const EXAMPLE_MODELS = [
  "nvidia/nemotron-3.5-lightning:free",
  "z-ai/glm-5.3:free",
  "google/gemma-4-31b-it:free",
  "openai/gpt-4o-mini",
  "anthropic/claude-3.5-sonnet",
];

export function OpenRouterRagSettingsForm({ initialSettings, stats }: Props) {
  // OpenRouter settings state
  const [saved, setSaved] = useState(initialSettings);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [clearKey, setClearKey] = useState(false);
  const [modelId, setModelId] = useState(initialSettings.modelId);

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    model?: string;
    latencyMs: number;
    reply?: string;
    error?: string;
  } | null>(null);

  // Laws library state
  const [documents, setDocuments] = useState<RagDocumentSummary[]>(stats.documents);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Upload new law state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCategory, setUploadCategory] = useState("legislation");
  const [uploadYear, setUploadYear] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Inspect chunks modal state
  const [inspectDoc, setInspectDoc] = useState<RagDocumentSummary | null>(null);
  const [inspectChunks, setInspectChunks] = useState<LawChunkItem[]>([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  const totalDocuments = documents.length;
  const totalChunks = useMemo(
    () => documents.reduce((acc, d) => acc + (d.chunkCount || 0), 0),
    [documents]
  );
  const totalPages = useMemo(
    () => documents.reduce((acc, d) => acc + (d.pageCount || 0), 0),
    [documents]
  );

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (categoryFilter !== "all" && doc.category.toLowerCase() !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.filePath.toLowerCase().includes(q) ||
        String(doc.year ?? "").includes(q)
      );
    });
  }, [documents, searchQuery, categoryFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(null);
    setSaveError(null);
    try {
      const res = await saveOpenRouterRagSettingsAction({
        apiKey: apiKey.trim() || undefined,
        clearApiKey: clearKey,
        modelId,
      });
      setSaved(res.settings);
      setApiKey("");
      setClearKey(false);
      setSaveSuccess(`Saved! Active OpenRouter model: ${res.settings.modelId}`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testOpenRouterRagConnectionAction({
        apiKey: apiKey.trim() || undefined,
        modelId: modelId.trim() || undefined,
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        latencyMs: 0,
        error: err instanceof Error ? err.message : "Connection test failed.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleUploadLaw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError("Please select a PDF or TXT law file to upload.");
      return;
    }

    setUploading(true);
    setUploadSuccess(null);
    setUploadError(null);

    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      if (uploadTitle.trim()) fd.append("title", uploadTitle.trim());
      fd.append("category", uploadCategory);
      if (uploadYear.trim()) fd.append("year", uploadYear.trim());

      const res = await fetch("/api/admin/rag/documents", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to upload and vectorize law.");
      }

      const newDoc = data.document as RagDocumentSummary;
      setDocuments((prev) => [newDoc, ...prev]);
      setUploadSuccess(
        `Vectorized "${newDoc.title}" (${newDoc.pageCount} pages → ${newDoc.chunkCount} pgvector chunks). It is now live in Citizen RAG Chat!`
      );
      setSelectedFile(null);
      setUploadTitle("");
      setUploadYear("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleInspectLaw = async (doc: RagDocumentSummary) => {
    setInspectDoc(doc);
    setInspectChunks([]);
    setLoadingChunks(true);
    try {
      const res = await fetch(`/api/admin/rag/documents/${doc.id}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.chunks)) {
        setInspectChunks(data.chunks);
      }
    } catch {
      // ignore
    } finally {
      setLoadingChunks(false);
    }
  };

  const handleDeleteLaw = async (doc: RagDocumentSummary) => {
    const confirmed = window.confirm(
      `Remove "${doc.title}" and all ${doc.chunkCount} vectorized chunks from the RAG Knowledgebase?`
    );
    if (!confirmed) return;

    setDeletingId(doc.id);
    try {
      const res = await fetch(`/api/admin/rag/documents/${doc.id}`, { method: "DELETE" });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
        if (inspectDoc?.id === doc.id) setInspectDoc(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="rounded-lg bg-teal/10 p-2.5 text-teal">
              <BookOpen className="size-5" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground font-medium">Vectorized Laws</p>
              <p className="font-heading text-xl font-bold text-navy">{totalDocuments}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="rounded-lg bg-navy/10 p-2.5 text-navy">
              <Database className="size-5" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground font-medium">pgvector Chunks</p>
              <p className="font-heading text-xl font-bold text-navy">
                {totalChunks.toLocaleString()}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-700">
              <Sparkles className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground font-medium">OpenRouter Status</p>
              <p className="text-sm font-bold text-navy truncate">
                {saved.apiKeySource !== "none" ? "Configured" : "API Key Needed"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 1. OpenRouter API Key & Model ID Form */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="font-heading text-lg text-navy flex items-center gap-2">
            <Key className="size-5 text-teal" />
            OpenRouter API &amp; Model Configuration
          </CardTitle>
          <CardDescription className="text-xs">
            Enter your OpenRouter API key and type any OpenRouter Model ID to power Citizen Legal
            RAG Chat. Values are stored securely in PostgreSQL.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          <form onSubmit={handleSave} className="space-y-5">
            {saveError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{saveError}</span>
              </div>
            )}
            {saveSuccess && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>{saveSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="openrouterApiKey" className="text-xs font-semibold">
                    OpenRouter API Key
                  </Label>
                  <span className="text-[11px] text-muted-foreground">
                    {saved.apiKeySource === "database"
                      ? `Saved in DB (${saved.apiKeyPreview})`
                      : saved.apiKeySource === "env"
                        ? `Env (${saved.apiKeyPreview})`
                        : "Not set"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="openrouterApiKey"
                      type={showKey ? "text" : "password"}
                      value={apiKey}
                      onChange={(e) => {
                        setApiKey(e.target.value);
                        if (clearKey) setClearKey(false);
                      }}
                      placeholder={
                        saved.apiKeySource !== "none"
                          ? "Leave blank to keep saved key"
                          : "sk-or-v1-..."
                      }
                      className="font-mono text-xs pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Toggle API key visibility"
                    >
                      {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  {saved.apiKeySource === "database" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      title="Clear saved API key"
                      onClick={() => {
                        setApiKey("");
                        setClearKey((v) => !v);
                      }}
                      className={clearKey ? "border-rose-400 bg-rose-50 text-rose-600" : ""}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
                {clearKey && (
                  <p className="text-[11px] text-rose-600">
                    Saved API key will be cleared when you click Save.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="openrouterModelId" className="text-xs font-semibold">
                  OpenRouter Model ID
                </Label>
                <Input
                  id="openrouterModelId"
                  type="text"
                  required
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  placeholder="e.g. google/gemini-2.0-flash-exp:free or openai/gpt-4o-mini"
                  className="font-mono text-xs"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {EXAMPLE_MODELS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setModelId(m)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-mono transition-colors ${
                        modelId === m
                          ? "border-teal bg-teal/10 text-teal font-semibold"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {testResult && (
              <div
                className={`rounded-lg border p-3 text-xs space-y-1 ${
                  testResult.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  {testResult.ok ? (
                    <>
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      Connected to <code className="font-mono">{testResult.model}</code> (
                      {testResult.latencyMs}ms)
                    </>
                  ) : (
                    <>
                      <AlertCircle className="size-4 text-rose-600" />
                      Connection failed ({testResult.latencyMs}ms)
                    </>
                  )}
                </div>
                <p className="text-[11px] opacity-90">
                  {testResult.ok ? testResult.reply : testResult.error}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTest}
                disabled={testing || saving}
                className="text-xs"
              >
                {testing ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Testing...
                  </>
                ) : (
                  <>
                    <Play className="size-3.5 mr-1.5 text-teal" />
                    Test Connection
                  </>
                )}
              </Button>

              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="bg-navy hover:bg-navy/90 text-white text-xs"
              >
                {saving ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="size-3.5 mr-1.5" />
                    Save OpenRouter Settings
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 2. Upload More Laws to RAG Pipeline */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="font-heading text-lg text-navy flex items-center gap-2">
            <Upload className="size-5 text-teal" />
            Upload &amp; Vectorize New Law
          </CardTitle>
          <CardDescription className="text-xs">
            Upload a PDF or TXT statute. It will be extracted, chunked, vectorized into 768-dim
            pgvector embeddings, and made immediately searchable in Citizen Legal RAG Chat.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          <form onSubmit={handleUploadLaw} className="space-y-4">
            {uploadError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}
            {uploadSuccess && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>{uploadSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="lawFile" className="text-xs font-semibold">
                  Law Document File (.pdf or .txt, max 40 MB)
                </Label>
                <Input
                  ref={fileInputRef}
                  id="lawFile"
                  type="file"
                  accept=".pdf,.txt,application/pdf,text/plain"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setSelectedFile(f);
                    if (f && !uploadTitle.trim()) {
                      setUploadTitle(
                        f.name
                          .replace(/\.(pdf|txt)$/i, "")
                          .replace(/_+/g, " ")
                          .trim()
                      );
                    }
                  }}
                  className="text-xs bg-white cursor-pointer"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lawTitle" className="text-xs font-semibold">
                  Law Title (Optional — auto-filled from filename)
                </Label>
                <Input
                  id="lawTitle"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. Sindh Rented Premises Ordinance, 1979"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="lawCategory" className="text-xs font-semibold">
                    Category
                  </Label>
                  <select
                    id="lawCategory"
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-navy"
                  >
                    <option value="legislation">Federal / Provincial Legislation</option>
                    <option value="constitution">Constitution</option>
                    <option value="regulation">Rules / Regulation</option>
                    <option value="other">Other Legal Document</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lawYear" className="text-xs font-semibold">
                    Year (Optional)
                  </Label>
                  <Input
                    id="lawYear"
                    type="number"
                    min={1850}
                    max={2100}
                    value={uploadYear}
                    onChange={(e) => setUploadYear(e.target.value)}
                    placeholder="e.g. 2026"
                    className="text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <Button
                type="submit"
                size="sm"
                disabled={uploading || !selectedFile}
                className="bg-teal hover:bg-teal-hover text-white text-xs"
              >
                {uploading ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Extracting &amp; Vectorizing...
                  </>
                ) : (
                  <>
                    <Upload className="size-3.5 mr-1.5" />
                    Upload &amp; Vectorize Law
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 3. View All Uploaded & Vectorized Laws */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="font-heading text-base text-navy flex items-center gap-2">
                <BookOpen className="size-4 text-teal" />
                Uploaded &amp; Vectorized Laws ({filteredDocuments.length} of {totalDocuments} ·{" "}
                {totalPages.toLocaleString()} Pages)
              </CardTitle>
              <CardDescription className="text-xs">
                Inspect vectorized statutory chunks or remove laws from the PostgreSQL RAG index.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="size-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search laws by title or year..."
                  className="h-8 pl-8 text-xs w-56"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-md border border-input bg-white px-2.5 text-xs text-slate-700"
              >
                <option value="all">All Categories</option>
                <option value="constitution">Constitution</option>
                <option value="legislation">Legislation</option>
                <option value="regulation">Regulation</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredDocuments.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              No vectorized laws match your filter.
            </p>
          ) : (
            <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
              {filteredDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-navy truncate">{doc.title}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="capitalize">{doc.category}</span>
                      {doc.year && <span>· {doc.year}</span>}
                      <span>· {doc.pageCount} pages</span>
                      <span className="font-mono text-[10px] text-slate-400 truncate max-w-[260px]">
                        · {doc.filePath}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className="font-mono text-[10px] bg-white">
                      {doc.chunkCount} chunks
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleInspectLaw(doc)}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      <FileText className="size-3 text-teal" />
                      View Chunks
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={deletingId === doc.id}
                      onClick={() => void handleDeleteLaw(doc)}
                      className="size-7 text-slate-400 hover:text-rose-600"
                      title="Delete law from RAG index"
                    >
                      {deletingId === doc.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Inspect Law Chunks Modal */}
      {inspectDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/70">
              <div className="min-w-0">
                <h3 className="font-heading text-base font-bold text-navy truncate">
                  {inspectDoc.title}
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {inspectDoc.category} {inspectDoc.year ? `· ${inspectDoc.year}` : ""} ·{" "}
                  {inspectDoc.pageCount} pages · {inspectDoc.chunkCount} vectorized chunks
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setInspectDoc(null)}
                className="size-8 shrink-0"
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {loadingChunks ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-teal" />
                  Loading vectorized chunks...
                </div>
              ) : inspectChunks.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">
                  No chunks found for this document.
                </p>
              ) : (
                inspectChunks.map((ch) => (
                  <div
                    key={ch.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-semibold text-navy">
                        Chunk #{ch.chunkIndex + 1}
                        {ch.sectionHeading ? ` — ${ch.sectionHeading}` : ""}
                      </span>
                      {ch.pageNumber && (
                        <Badge variant="outline" className="bg-white text-[10px]">
                          Page {ch.pageNumber}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {ch.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
