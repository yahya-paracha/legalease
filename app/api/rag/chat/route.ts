import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getPool } from "@/lib/db/pool";
import { answerCitizenLegalQuestion } from "@/lib/rag/service";

export async function POST(request: Request) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database connection unavailable." }, { status: 503 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      message?: string;
      conversationId?: string;
    };

    const messageText = typeof body.message === "string" ? body.message.trim() : "";
    if (!messageText) {
      return NextResponse.json({ error: "Please enter a legal question." }, { status: 400 });
    }
    if (messageText.length > 4000) {
      return NextResponse.json(
        { error: "Message is too long (maximum 4,000 characters)." },
        { status: 400 }
      );
    }

    let conversationId =
      typeof body.conversationId === "string" && body.conversationId.trim()
        ? body.conversationId.trim()
        : null;
    let conversationTitle = messageText.slice(0, 72);

    if (conversationId) {
      const existing = await pool.query<{ id: string; title: string }>(
        `SELECT id, title FROM public.rag_conversations WHERE id = $1 AND user_id = $2`,
        [conversationId, user.id]
      );
      if (existing.rows.length === 0) {
        conversationId = null;
      } else {
        conversationTitle = existing.rows[0].title;
      }
    }

    if (!conversationId) {
      const created = await pool.query<{ id: string; title: string }>(
        `INSERT INTO public.rag_conversations (user_id, title)
         VALUES ($1, $2)
         RETURNING id, title`,
        [user.id, conversationTitle]
      );
      conversationId = created.rows[0].id;
      conversationTitle = created.rows[0].title;
    }

    // Load recent conversation history before inserting the new user message
    const historyRes = await pool.query<{ role: "user" | "assistant"; content: string }>(
      `SELECT role, content
       FROM public.rag_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC
       LIMIT 12`,
      [conversationId]
    );

    // Save user message
    await pool.query(
      `INSERT INTO public.rag_messages (conversation_id, role, content)
       VALUES ($1, 'user', $2)`,
      [conversationId, messageText]
    );

    // Retrieve vectorized Pakistani laws + generate OpenRouter answer + smart lawyer recommendations
    const { answer, sources, model, recommendations } = await answerCitizenLegalQuestion(
      messageText,
      historyRes.rows
    );

    // Save assistant message
    const savedAssistant = await pool.query<{
      id: string;
      role: "assistant";
      content: string;
      sources: unknown;
      recommendations: unknown;
      model: string;
      created_at: string;
    }>(
      `INSERT INTO public.rag_messages (conversation_id, role, content, sources, recommendations, model)
       VALUES ($1, 'assistant', $2, $3::jsonb, $4::jsonb, $5)
       RETURNING id, role, content, sources, recommendations, model, created_at`,
      [conversationId, answer, JSON.stringify(sources), JSON.stringify(recommendations), model]
    );

    await pool.query(
      `UPDATE public.rag_conversations SET updated_at = now() WHERE id = $1`,
      [conversationId]
    );

    return NextResponse.json({
      conversationId,
      title: conversationTitle,
      message: savedAssistant.rows[0],
      sources,
      recommendations,
      model,
    });
  } catch (err) {
    console.error("[api/rag/chat]", err);
    const msg =
      err instanceof Error ? err.message : "Unable to process your legal question.";
    const status = msg.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
