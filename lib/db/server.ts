import { cookies, headers } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/config/database";
import { getSessionCookieOptions } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/db/admin";
import type { AuthCookieAdapter } from "@/lib/db/auth";
import { PostgresClient } from "@/lib/db/client";
import { getPool } from "@/lib/db/pool";

export { createAdminClient };

/**
 * Server-side PostgreSQL + Auth client for Server Components, Server Actions,
 * and Route Handlers. Reads session JWT from either the HttpOnly cookie or
 * an `Authorization: Bearer <token>` header (used by the Flutter mobile app).
 */
export async function createClient(): Promise<PostgresClient | null> {
  const pool = getPool();
  if (!pool) return null;

  const cookieStore = await cookies();
  let bearerToken: string | null = null;
  try {
    const headerStore = await headers();
    const authHeader = headerStore.get("authorization") ?? "";
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      bearerToken = authHeader.slice(7).trim() || null;
    }
  } catch {
    // headers() may not be available in some static contexts
  }

  const adapter: AuthCookieAdapter = {
    async getToken() {
      if (bearerToken) return bearerToken;
      return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
    },
    async setToken(token: string) {
      try {
        const opts = getSessionCookieOptions();
        cookieStore.set(opts.name, token, opts);
      } catch {
        // Ignored inside read-only Server Component renders
      }
    },
    async clearToken() {
      try {
        cookieStore.delete(SESSION_COOKIE_NAME);
      } catch {
        // Ignored inside read-only Server Component renders
      }
    },
  };

  return new PostgresClient(pool, adapter);
}
