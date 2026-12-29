import type { NextRequest } from "next/server";
import { getPool } from "@/lib/db/pool";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Serves binary files directly from PostgreSQL `public.stored_files`.
 * GET /api/storage/<bucket>/<file_path...>
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ bucket: string; path: string[] }> }
) {
  const pool = getPool();
  if (!pool) {
    return new Response("Database not configured", { status: 503 });
  }

  const { bucket, path: segments } = await context.params;
  const cleanBucket = bucket.replace(/[^a-zA-Z0-9_-]/g, "");
  const filePath = (segments ?? []).join("/").replace(/^\/+/, "");

  if (!cleanBucket || !filePath) {
    return new Response("Invalid file path", { status: 400 });
  }

  const res = await pool.query<{
    data: Buffer;
    content_type: string;
    original_name: string | null;
    size_bytes: number;
  }>(
    `SELECT data, content_type, original_name, size_bytes
     FROM public.stored_files
     WHERE bucket = $1 AND file_path = $2
     LIMIT 1`,
    [cleanBucket, filePath]
  );

  if (res.rows.length === 0) {
    return new Response("File not found", { status: 404 });
  }

  const file = res.rows[0];
  const body = new Uint8Array(file.data);

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": file.content_type || "application/octet-stream",
      "Content-Length": String(body.byteLength),
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      ...(file.original_name
        ? { "Content-Disposition": `inline; filename="${file.original_name.replace(/"/g, "")}"` }
        : {}),
    },
  });
}
