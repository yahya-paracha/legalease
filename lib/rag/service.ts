import { getPool } from "@/lib/db/pool";
import { toPgVectorLiteral, vectorizeText } from "@/lib/rag/vectorizer";
import {
  extractAiCategoryAnnotation,
  LAWYER_CATEGORIES,
  recommendLawyersForRagQuery,
  type LawyerRecommendationResult,
} from "@/lib/rag/recommend-lawyers";

export const RAG_SETTING_KEYS = {
  OPENROUTER_API_KEY: "openrouter_api_key",
  OPENROUTER_MODEL_ID: "openrouter_model_id",
} as const;

export interface OpenRouterRagSettings {
  apiKey: string | null;
  apiKeySource: "database" | "env" | "none";
  apiKeyPreview: string | null;
  modelId: string;
  updatedAt: string | null;
}

export interface RagSourceCitation {
  chunkId: string;
  documentId: string;
  title: string;
  category: string;
  year: number | null;
  pageNumber: number | null;
  sectionHeading: string | null;
  excerpt: string;
  score: number;
}

export interface RagChatMessageInput {
  role: "system" | "user" | "assistant";
  content: string;
}

export function maskSecret(key: string | null | undefined): string | null {
  if (!key) return null;
  const trimmed = key.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 10) return "••••••••";
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}

/**
 * Loads the Admin-configured OpenRouter API key and Model ID from PostgreSQL `platform_settings`
 * with server environment fallback.
 */
export async function getOpenRouterRagSettings(): Promise<OpenRouterRagSettings> {
  const pool = getPool();
  let dbKey = "";
  let dbModel = "";
  let updatedAt: string | null = null;

  if (pool) {
    try {
      const { rows } = await pool.query<{
        key: string;
        value: string | null;
        updated_at: string | null;
      }>(
        `SELECT key, value, updated_at
         FROM public.platform_settings
         WHERE key = ANY($1::text[])`,
        [[RAG_SETTING_KEYS.OPENROUTER_API_KEY, RAG_SETTING_KEYS.OPENROUTER_MODEL_ID]]
      );

      for (const r of rows) {
        if (r.key === RAG_SETTING_KEYS.OPENROUTER_API_KEY) {
          dbKey = (r.value ?? "").trim();
        } else if (r.key === RAG_SETTING_KEYS.OPENROUTER_MODEL_ID) {
          dbModel = (r.value ?? "").trim();
        }
        if (r.updated_at && (!updatedAt || r.updated_at > updatedAt)) {
          updatedAt = String(r.updated_at);
        }
      }
    } catch (err) {
      console.warn("[rag/service] Failed loading platform_settings:", err);
    }
  }

  const envKey = (process.env.OPENROUTER_API_KEY ?? "").trim();
  const apiKey = dbKey || envKey || null;
  const apiKeySource: "database" | "env" | "none" = dbKey
    ? "database"
    : envKey
      ? "env"
      : "none";

  const modelId =
    dbModel ||
    (process.env.OPENROUTER_MODEL ?? "").trim() ||
    "nvidia/nemotron-3.5-lightning:free";

  return {
    apiKey,
    apiKeySource,
    apiKeyPreview: maskSecret(apiKey),
    modelId,
    updatedAt,
  };
}

export interface RagDocumentSummary {
  id: string;
  title: string;
  filePath: string;
  category: string;
  year: number | null;
  pageCount: number;
  chunkCount: number;
  createdAt: string;
}

export async function getRagKnowledgeStats(): Promise<{
  totalDocuments: number;
  totalChunks: number;
  totalPages: number;
  documents: RagDocumentSummary[];
}> {
  const pool = getPool();
  if (!pool) {
    return { totalDocuments: 0, totalChunks: 0, totalPages: 0, documents: [] };
  }

  try {
    const [aggRes, docsRes] = await Promise.all([
      pool.query<{ docs: string; chunks: string; pages: string }>(
        `SELECT
           COUNT(*)::text AS docs,
           COALESCE(SUM(chunk_count), 0)::text AS chunks,
           COALESCE(SUM(page_count), 0)::text AS pages
         FROM public.rag_documents`
      ),
      pool.query<{
        id: string;
        title: string;
        file_path: string;
        category: string;
        year: number | null;
        page_count: number;
        chunk_count: number;
        created_at: string;
      }>(
        `SELECT id, title, file_path, category, year, page_count, chunk_count, created_at
         FROM public.rag_documents
         ORDER BY CASE WHEN category = 'constitution' THEN 0 ELSE 1 END, created_at DESC, year DESC NULLS LAST, title ASC`
      ),
    ]);

    const agg = aggRes.rows[0];
    return {
      totalDocuments: Number(agg?.docs ?? 0),
      totalChunks: Number(agg?.chunks ?? 0),
      totalPages: Number(agg?.pages ?? 0),
      documents: docsRes.rows.map((r) => ({
        id: r.id,
        title: r.title,
        filePath: r.file_path,
        category: r.category,
        year: r.year,
        pageCount: r.page_count,
        chunkCount: r.chunk_count,
        createdAt: String(r.created_at),
      })),
    };
  } catch {
    return { totalDocuments: 0, totalChunks: 0, totalPages: 0, documents: [] };
  }
}

/**
 * Hybrid pgvector cosine similarity + PostgreSQL full-text search over vectorized Knowledgebase laws.
 */
export async function retrieveRagContext(
  query: string,
  limit = 8
): Promise<RagSourceCitation[]> {
  const pool = getPool();
  if (!pool) return [];

  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const vecLiteral = toPgVectorLiteral(vectorizeText(cleanQuery));

  const { rows } = await pool.query<{
    chunk_id: string;
    document_id: string;
    title: string;
    category: string;
    year: number | null;
    page_number: number | null;
    section_heading: string | null;
    content: string;
    hybrid_score: number;
  }>(
    `WITH vec_candidates AS (
       SELECT
         c.id,
         c.document_id,
         c.page_number,
         c.section_heading,
         c.content,
         (1 - (c.embedding OPERATOR(extensions.<=>) $1::extensions.vector)) AS vec_sim,
         ts_rank_cd(c.search_tsv, websearch_to_tsquery('english', $2)) AS fts_rank
       FROM public.rag_chunks c
       ORDER BY c.embedding OPERATOR(extensions.<=>) $1::extensions.vector
       LIMIT 40
     ),
     fts_candidates AS (
       SELECT
         c.id,
         c.document_id,
         c.page_number,
         c.section_heading,
         c.content,
         (1 - (c.embedding OPERATOR(extensions.<=>) $1::extensions.vector)) AS vec_sim,
         ts_rank_cd(c.search_tsv, websearch_to_tsquery('english', $2)) AS fts_rank
       FROM public.rag_chunks c
       WHERE c.search_tsv @@ websearch_to_tsquery('english', $2)
       ORDER BY fts_rank DESC
       LIMIT 30
     ),
     merged AS (
       SELECT * FROM vec_candidates
       UNION
       SELECT * FROM fts_candidates
     )
     SELECT DISTINCT ON (m.id)
       m.id AS chunk_id,
       m.document_id,
       d.title,
       d.category,
       d.year,
       m.page_number,
       m.section_heading,
       m.content,
       (
         GREATEST(0, COALESCE(m.vec_sim, 0)) * 0.55 +
         LEAST(1.0, COALESCE(m.fts_rank, 0) * 2.5) * 0.45 +
         CASE WHEN d.title ILIKE '%' || split_part($2, ' ', 1) || '%' THEN 0.05 ELSE 0 END
       )::float AS hybrid_score
     FROM merged m
     JOIN public.rag_documents d ON d.id = m.document_id
     ORDER BY m.id, hybrid_score DESC`,
    [vecLiteral, cleanQuery]
  );

  // Sort by descending hybrid_score and cap per-document chunks so multiple statutes can contribute
  const sorted = rows.sort((a, b) => b.hybrid_score - a.hybrid_score);
  const perDocCount = new Map<string, number>();
  const selected: RagSourceCitation[] = [];

  for (const row of sorted) {
    const count = perDocCount.get(row.document_id) ?? 0;
    if (count >= 3) continue;
    perDocCount.set(row.document_id, count + 1);
    selected.push({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      title: row.title,
      category: row.category,
      year: row.year,
      pageNumber: row.page_number,
      sectionHeading: row.section_heading,
      excerpt: row.content.slice(0, 420),
      score: Number(Math.min(1, Math.max(0, row.hybrid_score)).toFixed(3)),
    });
    if (selected.length >= limit) break;
  }

  return selected;
}

export async function callOpenRouterChat(
  messages: RagChatMessageInput[],
  options?: {
    apiKeyOverride?: string;
    modelIdOverride?: string;
    temperature?: number;
    maxTokens?: number;
  }
): Promise<{ content: string; model: string }> {
  const settings = await getOpenRouterRagSettings();
  const apiKey = options?.apiKeyOverride?.trim() || settings.apiKey;
  const modelId = options?.modelIdOverride?.trim() || settings.modelId;

  if (!apiKey) {
    throw new Error(
      "OpenRouter API key is not configured yet. Please ask an Admin to add the OpenRouter API key in Admin → RAG & OpenRouter Settings."
    );
  }
  if (!modelId) {
    throw new Error(
      "OpenRouter Model ID is not configured. Please set a model ID in Admin → RAG & OpenRouter Settings."
    );
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://legaleasehelp.cloud";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);

  try {
    const doFetch = async (includeReasoningDisable: boolean) => {
      const payload: Record<string, unknown> = {
        model: modelId,
        messages,
        temperature: options?.temperature ?? 0.2,
        max_tokens: options?.maxTokens ?? 2200,
      };
      if (includeReasoningDisable) {
        payload.reasoning = { enabled: false };
      }
      return fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": siteUrl,
          "X-Title": "LegalEase Pakistan Legal RAG",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    };

    let res = await doFetch(true);
    if (res.status === 400) {
      const errText = await res.clone().text().catch(() => "");
      if (/reasoning/i.test(errText)) {
        res = await doFetch(false);
      }
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(
        `OpenRouter (${modelId}) returned HTTP ${res.status}: ${errBody.slice(0, 220) || res.statusText}`
      );
    }

    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{
        message?: {
          content?: string | Array<{ type?: string; text?: string }> | null;
        };
      }>;
    };

    const msg = data.choices?.[0]?.message;
    let content = "";
    if (typeof msg?.content === "string") {
      content = msg.content.trim();
    } else if (Array.isArray(msg?.content)) {
      content = msg.content
        .map((part) => (typeof part?.text === "string" ? part.text : ""))
        .join("\n")
        .trim();
    }

    if (!content) {
      throw new Error(
        `OpenRouter (${modelId}) returned an empty response. Try a reliable chat model like nvidia/nemotron-3.5-lightning:free or z-ai/glm-5.3:free.`
      );
    }

    return {
      content,
      model: data.model || modelId,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function answerCitizenLegalQuestion(
  question: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = []
): Promise<{
  answer: string;
  sources: RagSourceCitation[];
  model: string;
  recommendations: LawyerRecommendationResult;
}> {
  const sources = await retrieveRagContext(question, 7);

  const contextBlock =
    sources.length > 0
      ? sources
          .map(
            (s, i) =>
              `[Source ${i + 1}] ${s.title}${s.year ? ` (${s.year})` : ""}${
                s.pageNumber ? ` — Page ${s.pageNumber}` : ""
              }${s.sectionHeading ? ` — ${s.sectionHeading}` : ""}\n${s.excerpt}`
          )
          .join("\n\n---\n\n")
      : "No matching statutory passages were retrieved from the vectorized Pakistani legal Knowledgebase.";

  const systemPrompt = `You are LegalEase Pakistan's Legal Research Assistant for citizens.
Answer the citizen's legal question accurately, clearly, and compassionately using ONLY the retrieved excerpts from Pakistan's Constitution and Federal/Provincial Acts provided below.

Rules:
1. Ground your answer in the retrieved sources and cite the exact Act/Constitution name, Article/Section, and [Source #] inline.
2. Structure your answer with clear headings or bullet points in plain English that a Pakistani citizen can easily understand.
3. If the retrieved sources do not fully cover the citizen's question, explicitly state what is covered by the Knowledgebase and advise consulting a verified Bar Council advocate on LegalEase for case-specific legal representation.
4. Never fabricate section numbers, penalties, or case citations that are not present in the provided sources.
5. End with a one-sentence disclaimer that this is legal information, not formal legal representation.
6. On a final hidden line after the disclaimer, predict the single best lawyer specialization category for this citizen's question from this exact list: [${LAWYER_CATEGORIES.join(", ")}] in this exact HTML comment format:
<!-- LAWYER_CATEGORY: <Category> | REASON: <one concise sentence explaining why this category of advocate fits> -->

RETRIEVED PAKISTANI LEGAL KNOWLEDGEBASE CONTEXT:
${contextBlock}`;

  const recentHistory = history.slice(-6).map((m) => ({
    role: m.role,
    content: m.content.slice(0, 1500),
  }));

  const messages: RagChatMessageInput[] = [
    { role: "system", content: systemPrompt },
    ...recentHistory,
    { role: "user", content: question },
  ];

  const completion = await callOpenRouterChat(messages, {
    temperature: 0.2,
    maxTokens: 1800,
  });

  const { cleanAnswer, aiCategory, aiReason } = extractAiCategoryAnnotation(completion.content);
  const recommendations = await recommendLawyersForRagQuery({
    question,
    sources,
    aiCategory,
    aiReason,
    limit: 3,
  });

  return {
    answer: cleanAnswer,
    sources,
    model: completion.model,
    recommendations,
  };
}
