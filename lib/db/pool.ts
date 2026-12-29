import { Pool, types, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { getDatabaseUrl } from "@/lib/config/database";

// Return DATE, TIMESTAMP, and TIMESTAMPTZ columns as ISO strings rather than
// JS Date objects so React Server/Client Components and string comparisons
// (e.g. appointment_date === "YYYY-MM-DD") never fail or throw
// "Objects are not valid as a React child (found: [object Date])".
types.setTypeParser(types.builtins.DATE, (val: string) => val);
types.setTypeParser(types.builtins.TIMESTAMP, (val: string) => val);
types.setTypeParser(types.builtins.TIMESTAMPTZ, (val: string) => {
  const parsed = Date.parse(val);
  return Number.isNaN(parsed) ? val : new Date(parsed).toISOString();
});

declare global {
  var __legaleasePgPool: Pool | undefined;
}

/**
 * Returns the shared PostgreSQL connection pool (singleton across Next.js HMR).
 * Returns null if DATABASE_URL is not configured.
 */
export function getPool(): Pool | null {
  const rawConnectionString = getDatabaseUrl();
  if (!rawConnectionString) return null;

  // Prefer IPv4 127.0.0.1 over localhost to avoid Windows IPv6 ::1 connection fallback latency (~1000ms)
  const connectionString = rawConnectionString.replace(/@localhost(?=[:/])/i, "@127.0.0.1");
  const isLocal =
    connectionString.includes("@127.0.0.1") ||
    connectionString.includes("@postgres:");
  const wantsSsl =
    /[?&]sslmode=(require|verify-ca|verify-full)/i.test(connectionString) ||
    process.env.PG_SSL === "true";

  if (!globalThis.__legaleasePgPool) {
    globalThis.__legaleasePgPool = new Pool({
      connectionString,
      min: Number(process.env.PG_POOL_MIN ?? (isLocal ? 2 : 0)),
      max: Number(process.env.PG_POOL_MAX ?? (isLocal ? 20 : 10)),
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      idleTimeoutMillis: isLocal ? 60_000 : 20_000,
      connectionTimeoutMillis: 10_000,
      ...(wantsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });

    globalThis.__legaleasePgPool.on("error", (err) => {
      console.error("[pg] Unexpected idle client error:", err.message);
    });
  }

  return globalThis.__legaleasePgPool;
}

export async function query<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPool();
  if (!pool) {
    throw new Error("PostgreSQL database is not configured. Set DATABASE_URL in .env.local.");
  }
  return pool.query<T>(text, params);
}

export async function queryOne<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<T | null> {
  const res = await query<T>(text, params);
  return res.rows[0] ?? null;
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPool();
  if (!pool) {
    throw new Error("PostgreSQL database is not configured. Set DATABASE_URL in .env.local.");
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Runs a callback inside a PostgreSQL transaction with `app.current_user_id` set
 * so stored procedures using `public.current_user_id()` know the caller identity.
 */
export async function withUserContext<T>(
  userId: string | null | undefined,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  return withTransaction(async (client) => {
    if (userId) {
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
    }
    return fn(client);
  });
}
