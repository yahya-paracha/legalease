import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getPool } from "@/lib/db/pool";

export async function GET() {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ conversations: [] });
    }

    const { rows } = await pool.query<{
      id: string;
      title: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT id, title, created_at, updated_at
       FROM public.rag_conversations
       WHERE user_id = $1
       ORDER BY updated_at DESC
       LIMIT 30`,
      [user.id]
    );

    return NextResponse.json({ conversations: rows });
  } catch (err) {
    console.error("[api/rag/conversations]", err);
    return NextResponse.json(
      { error: "Failed to load conversations." },
      { status: 500 }
    );
  }
}
