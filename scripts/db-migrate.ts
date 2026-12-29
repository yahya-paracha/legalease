/**
 * Applies `database/schema.sql` idempotently to the configured PostgreSQL database.
 * Usage: npm run db:migrate
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { loadEnv } from "./lib/load-env";
import { getPool } from "../lib/db/pool";

loadEnv();

async function main() {
  const pool = getPool();
  if (!pool) {
    console.error("FATAL: DATABASE_URL is not set. Run `docker compose up -d postgres` and configure .env.local.");
    process.exit(1);
  }

  const schemaPath = path.resolve(process.cwd(), "database", "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");

  console.log(`Applying PostgreSQL schema (${sql.length} bytes)...`);
  await pool.query(sql);

  for (const extraSql of ["03-realtime-triggers.sql", "04-performance-indexes.sql", "05-stored-files.sql"]) {
    const extraPath = path.resolve(process.cwd(), "docker", "postgres", "init", extraSql);
    if (fs.existsSync(extraPath)) {
      await pool.query(fs.readFileSync(extraPath, "utf8"));
    }
  }

  const tables = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`
  );
  const exts = await pool.query<{ extname: string }>(
    `SELECT extname FROM pg_extension WHERE extname IN ('vector', 'postgis', 'pgcrypto', 'uuid-ossp') ORDER BY extname`
  );

  console.log(`Schema applied successfully. Public tables: ${tables.rows.length}`);
  console.log(`Active extensions: ${exts.rows.map((r) => r.extname).join(", ")}`);
  await pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
