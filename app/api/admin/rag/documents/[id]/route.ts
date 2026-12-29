import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getPool } from "@/lib/db/pool";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile || profile.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await params;
    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
    }

    const docRes = await pool.query<{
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
       WHERE id = $1`,
      [id]
    );

    if (docRes.rows.length === 0) {
      return NextResponse.json({ error: "Law document not found." }, { status: 404 });
    }

    const chunksRes = await pool.query<{
      id: string;
      chunk_index: number;
      page_number: number | null;
      section_heading: string | null;
      content: string;
    }>(
      `SELECT id, chunk_index, page_number, section_heading, content
       FROM public.rag_chunks
       WHERE document_id = $1
       ORDER BY chunk_index ASC
       LIMIT 100`,
      [id]
    );

    const d = docRes.rows[0];
    return NextResponse.json({
      document: {
        id: d.id,
        title: d.title,
        filePath: d.file_path,
        category: d.category,
        year: d.year,
        pageCount: d.page_count,
        chunkCount: d.chunk_count,
        createdAt: d.created_at,
      },
      chunks: chunksRes.rows.map((c) => ({
        id: c.id,
        chunkIndex: c.chunk_index,
        pageNumber: c.page_number,
        sectionHeading: c.section_heading,
        content: c.content,
      })),
    });
  } catch (err) {
    console.error("[api/admin/rag/documents/[id] GET]", err);
    return NextResponse.json({ error: "Failed to load law chunks." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile || profile.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const { id } = await params;
    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
    }

    const del = await pool.query(
      `DELETE FROM public.rag_documents WHERE id = $1 RETURNING id`,
      [id]
    );

    if (del.rows.length === 0) {
      return NextResponse.json({ error: "Law document not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[api/admin/rag/documents/[id] DELETE]", err);
    return NextResponse.json({ error: "Failed to delete law document." }, { status: 500 });
  }
}
