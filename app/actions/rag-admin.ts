"use server";

import { revalidatePath } from "next/cache";
import { getAuthState } from "@/lib/auth/profile";
import { getPool } from "@/lib/db/pool";
import {
  RAG_SETTING_KEYS,
  callOpenRouterChat,
  getOpenRouterRagSettings,
  type OpenRouterRagSettings,
} from "@/lib/rag/service";

async function assertAdmin() {
  const { user, profile } = await getAuthState();
  if (!user || !profile || profile.role !== "admin") {
    throw new Error("Unauthorized: Administrator access required.");
  }
  return { user, profile };
}

export async function saveOpenRouterRagSettingsAction(input: {
  apiKey?: string;
  clearApiKey?: boolean;
  modelId: string;
}): Promise<{ success: true; settings: Omit<OpenRouterRagSettings, "apiKey"> }> {
  const { user } = await assertAdmin();
  const pool = getPool();
  if (!pool) throw new Error("Database connection unavailable.");

  const cleanModelId = input.modelId.trim();
  if (!cleanModelId) {
    throw new Error("Please enter a valid OpenRouter Model ID.");
  }

  const nowIso = new Date().toISOString();

  await pool.query(
    `INSERT INTO public.platform_settings (key, value, description, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = EXCLUDED.updated_at`,
    [
      RAG_SETTING_KEYS.OPENROUTER_MODEL_ID,
      cleanModelId,
      "OpenRouter model ID for citizen RAG legal chat",
      user.id,
      nowIso,
    ]
  );

  if (input.clearApiKey) {
    await pool.query(
      `INSERT INTO public.platform_settings (key, value, description, updated_by, updated_at)
       VALUES ($1, '', $2, $3, $4)
       ON CONFLICT (key) DO UPDATE
         SET value = '',
             updated_by = EXCLUDED.updated_by,
             updated_at = EXCLUDED.updated_at`,
      [
        RAG_SETTING_KEYS.OPENROUTER_API_KEY,
        "OpenRouter API key for citizen RAG legal chat",
        user.id,
        nowIso,
      ]
    );
  } else if (input.apiKey && input.apiKey.trim().length > 0) {
    await pool.query(
      `INSERT INTO public.platform_settings (key, value, description, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value,
             updated_by = EXCLUDED.updated_by,
             updated_at = EXCLUDED.updated_at`,
      [
        RAG_SETTING_KEYS.OPENROUTER_API_KEY,
        input.apiKey.trim(),
        "OpenRouter API key for citizen RAG legal chat",
        user.id,
        nowIso,
      ]
    );
  }

  revalidatePath("/admin/rag");
  revalidatePath("/admin/settings");

  const updated = await getOpenRouterRagSettings();
  return {
    success: true,
    settings: {
      apiKeySource: updated.apiKeySource,
      apiKeyPreview: updated.apiKeyPreview,
      modelId: updated.modelId,
      updatedAt: updated.updatedAt,
    },
  };
}

export async function testOpenRouterRagConnectionAction(input: {
  apiKey?: string;
  modelId?: string;
}): Promise<{
  ok: boolean;
  model?: string;
  latencyMs: number;
  reply?: string;
  error?: string;
}> {
  await assertAdmin();
  const started = Date.now();
  try {
    const res = await callOpenRouterChat(
      [
        {
          role: "system",
          content: "You are LegalEase Pakistan's RAG connection check. Reply in one short sentence.",
        },
        {
          role: "user",
          content: "Confirm OpenRouter is connected for Pakistani Legal RAG.",
        },
      ],
      {
        apiKeyOverride: input.apiKey?.trim() || undefined,
        modelIdOverride: input.modelId?.trim() || undefined,
        maxTokens: 450,
        temperature: 0.1,
      }
    );

    return {
      ok: true,
      model: res.model,
      latencyMs: Date.now() - started,
      reply: res.content.slice(0, 200),
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : "OpenRouter connection test failed.",
    };
  }
}
