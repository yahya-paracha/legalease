import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getPool } from "@/lib/db/pool";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { id } = await params;
    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
    }

    const conv = await pool.query<{ id: string; title: string }>(
      `SELECT id, title FROM public.rag_conversations WHERE id = $1 AND user_id = $2`,
      [id, user.id]
    );
    if (conv.rows.length === 0) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    }

    const msgs = await pool.query<{
      id: string;
      role: "user" | "assistant";
      content: string;
      sources: unknown;
      recommendations: unknown;
      model: string | null;
      created_at: string;
    }>(
      `SELECT id, role, content, sources, recommendations, model, created_at
       FROM public.rag_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC`,
      [id]
    );

    return NextResponse.json({
      conversation: conv.rows[0],
      messages: msgs.rows,
    });
  } catch (err) {
    console.error("[api/rag/conversations/[id] GET]", err);
    return NextResponse.json({ error: "Failed to load messages." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { id } = await params;
    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
    }

    await pool.query(
      `DELETE FROM public.rag_conversations WHERE id = $1 AND user_id = $2`,
      [id, user.id]
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[api/rag/conversations/[id] DELETE]", err);
    return NextResponse.json({ error: "Failed to delete conversation." }, { status: 500 });
  }
}
