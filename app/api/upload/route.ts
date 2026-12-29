import { NextResponse } from "next/server";
import { getAuthState } from "@/lib/auth/profile";
import { storeFileInPostgres } from "@/lib/storage/postgres";

export const dynamic = "force-dynamic";

/**
 * Universal Secure File Upload Route.
 * Persists all uploaded files directly in PostgreSQL (`public.stored_files` BYTEA).
 * Handles avatars, lawyer verification credentials, citizen private files, and case documents.
 */
export async function POST(request: Request) {
  try {
    const { user, profile } = await getAuthState();
    if (!user || !profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const type = (formData.get("type") as string) || "document";
    const entityId = (formData.get("entityId") as string) || user.id;

    if (!file) {
      return NextResponse.json({ error: "No file provided for upload" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const originalName = file.name;
    const cleanName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_");

    const bucket =
      type === "avatar"
        ? "avatars"
        : type === "license" || type === "additional" || type === "id_proof"
          ? "verifications"
          : type === "citizen_file"
            ? "citizen-files"
            : "documents";

    const filePath = `${entityId}/${Date.now()}_${cleanName}`;
    const stored = await storeFileInPostgres({
      bucket,
      filePath,
      buffer,
      originalName,
      contentType: file.type || "application/octet-stream",
      uploadedBy: user.id,
    });

    return NextResponse.json({
      success: true,
      id: stored.id,
      url: stored.url,
      storagePath: stored.url,
      fileName: originalName,
      fileSize: stored.bytes,
      mimeType: stored.contentType,
      storageProvider: "postgresql",
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
