import { NextResponse } from "next/server";
import { getPool } from "@/lib/db/pool";
import { getAuthState } from "@/lib/auth/profile";

/**
 * Authenticated Document Resolver.
 * Serves stored files directly from PostgreSQL (`public.stored_files`).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { user, profile } = await getAuthState();
  if (!user || !profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { path } = await context.params;
  const fullPath = (path ?? []).join("/").replace(/^\/+/, "");
  if (!fullPath) {
    return NextResponse.json({ error: "Document path is required" }, { status: 400 });
  }

  // If the path already points to our PostgreSQL storage URL
  if (fullPath.startsWith("api/storage/")) {
    return NextResponse.redirect(new URL(`/${fullPath}`, request.url));
  }

  const pool = getPool();
  if (pool) {
    const res = await pool.query<{
      data: Buffer;
      content_type: string;
      original_name: string | null;
    }>(
      `SELECT data, content_type, original_name
       FROM public.stored_files
       WHERE file_path = $1 OR (bucket || '/' || file_path) = $1
       ORDER BY updated_at DESC
       LIMIT 1`,
      [fullPath]
    );

    if (res.rows.length > 0) {
      const file = res.rows[0];
      const body = new Uint8Array(file.data);
      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": file.content_type || "application/octet-stream",
          "Content-Length": String(body.byteLength),
          "Cache-Control": "private, max-age=3600",
          ...(file.original_name
            ? {
                "Content-Disposition": `inline; filename="${file.original_name.replace(/"/g, "")}"`,
              }
            : {}),
        },
      });
    }
  }

  return NextResponse.json(
    { error: "Document not found in PostgreSQL storage.", path: fullPath },
    { status: 404 }
  );
}
