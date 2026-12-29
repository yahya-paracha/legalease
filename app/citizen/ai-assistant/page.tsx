import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthState } from "@/lib/auth/profile";
import { getPool } from "@/lib/db/pool";
import { getOpenRouterRagSettings, getRagKnowledgeStats } from "@/lib/rag/service";
import {
  CitizenRagChatClient,
  type ConversationSummary,
} from "@/components/citizen/rag-chat-client";

export const metadata: Metadata = {
  title: "Legal RAG Chat | LegalEase Citizen Portal",
  description:
    "Ask questions about Pakistani laws grounded in the vectorized Constitution & Federal Legislation Knowledgebase.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function CitizenRagChatPage() {
  const { user, profile } = await getAuthState();
  if (!user || !profile) {
    redirect("/login?next=/citizen/ai-assistant");
  }

  const pool = getPool();
  const [settings, stats, convRes] = await Promise.all([
    getOpenRouterRagSettings(),
    getRagKnowledgeStats(),
    pool
      ? pool
          .query<ConversationSummary>(
            `SELECT id, title, updated_at
             FROM public.rag_conversations
             WHERE user_id = $1
             ORDER BY updated_at DESC
             LIMIT 30`,
            [user.id]
          )
          .catch(() => ({ rows: [] as ConversationSummary[] }))
      : Promise.resolve({ rows: [] as ConversationSummary[] }),
  ]);

  return (
    <CitizenRagChatClient
      initialConversations={convRes.rows}
      totalIndexedLaws={stats.totalDocuments}
      totalIndexedChunks={stats.totalChunks}
      isConfigured={Boolean(settings.apiKey)}
    />
  );
}
