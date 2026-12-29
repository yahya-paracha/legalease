import { isDatabaseConfigured } from "@/lib/config/database";
import { PostgresClient } from "@/lib/db/client";
import { getPool } from "@/lib/db/pool";

/**
 * Server-only PostgreSQL client without cookie context.
 * Use in CLI scripts, webhooks, cron jobs, and admin-only server actions.
 */
export function createAdminClient(): PostgresClient | null {
  const pool = getPool();
  if (!pool) return null;
  return new PostgresClient(pool);
}

export function isAdminConfigured(): boolean {
  return isDatabaseConfigured();
}

export const getAdminDb = createAdminClient;
