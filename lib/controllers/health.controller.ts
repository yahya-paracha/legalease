import { getPool } from "@/lib/db/pool";
import { apiError, apiOk } from "@/lib/core/http-response";

/**
 * ISO/IEC 25010 Reliability & Observability health-check controller.
 * Verifies PostgreSQL connectivity and active pgvector/postgis extensions.
 */
export const HealthController = {
  async check() {
    const startedAt = Date.now();
    const pool = getPool();
    if (!pool) {
      return apiError("Database not configured", 503, "DB_NOT_CONFIGURED");
    }

    try {
      const res = await pool.query<{ extname: string }>(
        `SELECT extname FROM pg_extension WHERE extname IN ('vector', 'postgis', 'pgcrypto', 'uuid-ossp') ORDER BY extname`
      );
      return apiOk({
        status: "healthy",
        database: "postgresql",
        latencyMs: Date.now() - startedAt,
        extensions: res.rows.map((r) => r.extname),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return apiError(
        err instanceof Error ? err.message : "Database health check failed",
        503,
        "DB_UNREACHABLE"
      );
    }
  },
};
