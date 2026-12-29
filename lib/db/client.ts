import type { Pool } from "pg";
import { PostgresAuthClient, type AuthCookieAdapter } from "@/lib/db/auth";
import { withUserContext } from "@/lib/db/pool";
import { PostgresTableQuery, type DbResponse } from "@/lib/db/query-builder";
import { createPostgresStorageClient } from "@/lib/storage/postgres";

const IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export class PostgresClient {
  public readonly auth: PostgresAuthClient;
  public readonly storage: ReturnType<typeof createPostgresStorageClient>;

  constructor(
    public readonly pool: Pool,
    cookies?: AuthCookieAdapter
  ) {
    this.auth = new PostgresAuthClient(pool, cookies);
    this.storage = createPostgresStorageClient(pool);
  }

  from<T = any[]>(table: string): PostgresTableQuery<T> {
    return new PostgresTableQuery<T>(this.pool, table);
  }

  /**
   * Executes a PostgreSQL stored function in `public.<fnName>` with named
   * parameters and sets `app.current_user_id` for the transaction.
   */
  async rpc<T = any>(
    fnName: string,
    paramsObj?: Record<string, unknown>
  ): Promise<DbResponse<T>> {
    if (!IDENT_RE.test(fnName)) {
      return { data: null as T, error: { message: `Invalid RPC name: ${fnName}` } };
    }

    try {
      const entries = Object.entries(paramsObj ?? {}).filter(([, v]) => v !== undefined);
      const values: unknown[] = [];
      const namedArgs: string[] = [];

      for (const [key, rawVal] of entries) {
        if (!IDENT_RE.test(key)) {
          return { data: null as T, error: { message: `Invalid RPC argument: ${key}` } };
        }
        // Validate INET parameters: omit invalid/null strings so Postgres uses DEFAULT NULL
        if (key === "p_citizen_ip") {
          const ipStr = typeof rawVal === "string" ? rawVal.trim() : "";
          const isValidIp =
            /^(\d{1,3}\.){3}\d{1,3}$/.test(ipStr) ||
            /^[0-9a-fA-F:]+$/.test(ipStr);
          if (!ipStr || !isValidIp) {
            continue;
          }
          values.push(ipStr);
          namedArgs.push(`${key} := $${values.length}::inet`);
          continue;
        }
        // Convert numeric embedding arrays to pgvector literal string
        let val = rawVal;
        if (key === "query_embedding" && Array.isArray(rawVal)) {
          val = `[${rawVal.join(",")}]`;
        }
        values.push(val);
        if (key === "query_embedding") {
          namedArgs.push(`${key} := $${values.length}::extensions.vector`);
        } else {
          namedArgs.push(`${key} := $${values.length}`);
        }
      }

      const sql = `SELECT * FROM public."${fnName}"(${namedArgs.join(", ")})`;
      const currentUserId = await this.auth.getCurrentUserId();

      const res = await withUserContext(currentUserId, async (client) => {
        return client.query(sql, values);
      });

      // Scalar / JSONB returning functions return a single row with a single column matching fnName
      if (
        res.rows.length === 1 &&
        res.fields.length === 1 &&
        res.fields[0].name === fnName
      ) {
        return { data: res.rows[0][fnName] as T, error: null };
      }

      return { data: res.rows as T, error: null };
    } catch (err) {
      const e = err as Record<string, unknown>;
      return {
        data: null as T,
        error: {
          message: typeof e?.message === "string" ? e.message : String(err),
          code: typeof e?.code === "string" ? e.code : undefined,
          details: typeof e?.detail === "string" ? e.detail : undefined,
        },
      };
    }
  }
}

export type DbClient = PostgresClient;
