import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { getAuthState } from "@/lib/auth/profile";
import { getOpenRouterRagSettings, getRagKnowledgeStats } from "@/lib/rag/service";
import { OpenRouterRagSettingsForm } from "@/components/admin/openrouter-rag-settings";

export const metadata: Metadata = {
  title: "RAG & OpenRouter Settings | LegalEase Admin",
  description: "Configure OpenRouter API key and model ID for Citizen Legal RAG Chat.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function AdminRagSettingsPage() {
  const { user, profile } = await getAuthState();
  if (!user || !profile || profile.role !== "admin") {
    redirect("/");
  }

  const [settings, stats] = await Promise.all([
    getOpenRouterRagSettings(),
    getRagKnowledgeStats(),
  ]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="font-heading text-2xl font-bold text-navy flex items-center gap-2">
          <Sparkles className="size-6 text-teal" />
          Legal RAG &amp; OpenRouter Settings
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Configure the OpenRouter API key and Model ID powering the Citizen Legal RAG Chat
          grounded in your vectorized Pakistani laws Knowledgebase.
        </p>
      </div>

      <OpenRouterRagSettingsForm
        initialSettings={{
          apiKeySource: settings.apiKeySource,
          apiKeyPreview: settings.apiKeyPreview,
          modelId: settings.modelId,
          updatedAt: settings.updatedAt,
        }}
        stats={stats}
      />
    </div>
  );
}
