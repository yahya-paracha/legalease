import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { getPool } from "@/lib/db/pool";
import { ingestLawFileToRag } from "@/lib/rag/ingest";

export async function GET(request: Request) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile || profile.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
    }

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const category = (searchParams.get("category") || "all").trim().toLowerCase();

    const params: unknown[] = [];
    const where: string[] = [];

    if (q) {
      params.push(`%${q}%`);
      where.push(`(title ILIKE $${params.length} OR file_path ILIKE $${params.length})`);
    }
    if (category && category !== "all") {
      params.push(category);
      where.push(`LOWER(category) = $${params.length}`);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const { rows } = await pool.query<{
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
       ${whereClause}
       ORDER BY created_at DESC, year DESC NULLS LAST, title ASC`,
      params
    );

    return NextResponse.json({
      documents: rows.map((r) => ({
        id: r.id,
        title: r.title,
        filePath: r.file_path,
        category: r.category,
        year: r.year,
        pageCount: r.page_count,
        chunkCount: r.chunk_count,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    console.error("[api/admin/rag/documents GET]", err);
    return NextResponse.json(
      { error: "Failed to load vectorized laws." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile || profile.role !== "admin") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please select a PDF or TXT law file." }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
    }
    if (file.size > 40 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds maximum size of 40 MB." },
        { status: 400 }
      );
    }

    const title = String(formData.get("title") || "").trim() || undefined;
    const category = String(formData.get("category") || "legislation").trim() || "legislation";
    const yearRaw = String(formData.get("year") || "").trim();
    const year = yearRaw ? Number(yearRaw) : null;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const ingested = await ingestLawFileToRag({
      filename: file.name,
      buffer,
      title,
      category,
      year: year && Number.isFinite(year) ? year : null,
    });

    return NextResponse.json({
      success: true,
      document: ingested,
    });
  } catch (err) {
    console.error("[api/admin/rag/documents POST]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to vectorize uploaded law." },
      { status: 500 }
    );
  }
}
