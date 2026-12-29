import type { Pool } from "pg";
import { getPool } from "@/lib/db/pool";

export interface StoredFileResult {
  id: string;
  bucket: string;
  filePath: string;
  url: string;
  bytes: number;
  contentType: string;
}

function normalizePath(filePath: string): string {
  return filePath
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\.\.+/g, "");
}

function buildFileUrl(bucket: string, filePath: string): string {
  const cleanBucket = encodeURIComponent(bucket.trim());
  const cleanPath = normalizePath(filePath)
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `/api/storage/${cleanBucket}/${cleanPath}`;
}

async function toBuffer(
  fileBody: Buffer | Uint8Array | ArrayBuffer | Blob | File | string
): Promise<Buffer> {
  if (Buffer.isBuffer(fileBody)) return fileBody;
  if (fileBody instanceof Uint8Array) return Buffer.from(fileBody);
  if (fileBody instanceof ArrayBuffer) return Buffer.from(fileBody);
  if (typeof fileBody === "string") return Buffer.from(fileBody, "utf8");
  if (typeof (fileBody as Blob).arrayBuffer === "function") {
    return Buffer.from(await (fileBody as Blob).arrayBuffer());
  }
  throw new Error("Unsupported file payload type");
}

/**
 * Direct helper to persist any uploaded file (avatar, law PDF, ATL sheet,
 * verification doc, citizen vault file) in PostgreSQL `public.stored_files`.
 */
export async function storeFileInPostgres(params: {
  bucket: string;
  filePath: string;
  buffer: Buffer;
  originalName?: string;
  contentType?: string;
  uploadedBy?: string | null;
}): Promise<StoredFileResult> {
  const pool = getPool();
  if (!pool) {
    throw new Error("PostgreSQL database is not configured.");
  }

  const cleanBucket = params.bucket.replace(/[^a-zA-Z0-9_-]/g, "");
  const cleanPath = normalizePath(params.filePath);
  const contentType = params.contentType || "application/octet-stream";

  const res = await pool.query<{ id: string }>(
    `INSERT INTO public.stored_files (bucket, file_path, original_name, content_type, size_bytes, data, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (bucket, file_path) DO UPDATE SET
       original_name = EXCLUDED.original_name,
       content_type = EXCLUDED.content_type,
       size_bytes = EXCLUDED.size_bytes,
       data = EXCLUDED.data,
       uploaded_by = COALESCE(EXCLUDED.uploaded_by, public.stored_files.uploaded_by),
       updated_at = now()
     RETURNING id`,
    [
      cleanBucket,
      cleanPath,
      params.originalName ?? cleanPath.split("/").pop() ?? null,
      contentType,
      params.buffer.length,
      params.buffer,
      params.uploadedBy ?? null,
    ]
  );

  return {
    id: res.rows[0].id,
    bucket: cleanBucket,
    filePath: cleanPath,
    url: buildFileUrl(cleanBucket, cleanPath),
    bytes: params.buffer.length,
    contentType,
  };
}

/**
 * PostgreSQL-backed storage adapter attached to `PostgresClient.storage`.
 * Works seamlessly across Docker, local dev, and serverless deployments.
 */
export function createPostgresStorageClient(pool: Pool) {
  return {
    from(bucket: string) {
      const cleanBucket = bucket.replace(/[^a-zA-Z0-9_-]/g, "");
      return {
        async upload(
          filePath: string,
          fileBody: Buffer | Uint8Array | ArrayBuffer | Blob | File | string,
          options?: { contentType?: string; upsert?: boolean; cacheControl?: string }
        ): Promise<{ data: { path: string; url: string } | null; error: { message: string } | null }> {
          try {
            const cleanPath = normalizePath(filePath);
            const buffer = await toBuffer(fileBody);
            const contentType = options?.contentType || "application/octet-stream";

            await pool.query(
              `INSERT INTO public.stored_files (bucket, file_path, original_name, content_type, size_bytes, data)
               VALUES ($1, $2, $3, $4, $5, $6)
               ON CONFLICT (bucket, file_path) DO UPDATE SET
                 content_type = EXCLUDED.content_type,
                 size_bytes = EXCLUDED.size_bytes,
                 data = EXCLUDED.data,
                 updated_at = now()`,
              [
                cleanBucket,
                cleanPath,
                cleanPath.split("/").pop() ?? null,
                contentType,
                buffer.length,
                buffer,
              ]
            );

            return {
              data: { path: cleanPath, url: buildFileUrl(cleanBucket, cleanPath) },
              error: null,
            };
          } catch (err) {
            return {
              data: null,
              error: { message: err instanceof Error ? err.message : "Upload failed" },
            };
          }
        },

        async download(
          filePath: string
        ): Promise<{ data: Blob | null; error: { message: string } | null }> {
          try {
            const cleanPath = normalizePath(filePath);
            const res = await pool.query<{ data: Buffer; content_type: string }>(
              `SELECT data, content_type FROM public.stored_files WHERE bucket = $1 AND file_path = $2 LIMIT 1`,
              [cleanBucket, cleanPath]
            );
            if (res.rows.length === 0) {
              return { data: null, error: { message: "File not found in PostgreSQL storage" } };
            }
            const bytes = new Uint8Array(res.rows[0].data);
            return {
              data: new Blob([bytes], { type: res.rows[0].content_type }),
              error: null,
            };
          } catch (err) {
            return {
              data: null,
              error: { message: err instanceof Error ? err.message : "Download failed" },
            };
          }
        },

        async remove(
          paths: string[]
        ): Promise<{ data: { name: string }[] | null; error: { message: string } | null }> {
          try {
            const cleanPaths = paths.map(normalizePath);
            if (cleanPaths.length > 0) {
              await pool.query(
                `DELETE FROM public.stored_files WHERE bucket = $1 AND file_path = ANY($2::text[])`,
                [cleanBucket, cleanPaths]
              );
            }
            return { data: cleanPaths.map((name) => ({ name })), error: null };
          } catch (err) {
            return {
              data: null,
              error: { message: err instanceof Error ? err.message : "Remove failed" },
            };
          }
        },

        getPublicUrl(filePath: string): { data: { publicUrl: string } } {
          return { data: { publicUrl: buildFileUrl(cleanBucket, filePath) } };
        },

        async createSignedUrl(
          filePath: string,
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          _expiresIn?: number
        ): Promise<{ data: { signedUrl: string } | null; error: { message: string } | null }> {
          return {
            data: { signedUrl: buildFileUrl(cleanBucket, filePath) },
            error: null,
          };
        },
      };
    },
  };
}
