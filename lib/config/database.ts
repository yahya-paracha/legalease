/**
 * Central PostgreSQL & Auth configuration for LegalEase Pakistan.
 * Server-only: never import DATABASE_URL or AUTH_JWT_SECRET into client bundles.
 */

export const SESSION_COOKIE_NAME = "legalease_session";

export function getDatabaseUrl(): string | null {
  const direct =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    process.env.NEON_DATABASE_URL?.trim();
  if (direct) return direct;

  const host = process.env.POSTGRES_HOST?.trim();
  const db = process.env.POSTGRES_DB?.trim();
  const user = process.env.POSTGRES_USER?.trim();
  const password = process.env.POSTGRES_PASSWORD?.trim();
  const port = process.env.POSTGRES_PORT?.trim() || "5432";

  if (host && db && user && password) {
    return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${db}`;
  }

  return null;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export function getJwtSecretBytes(): Uint8Array {
  const secret =
    process.env.AUTH_JWT_SECRET?.trim() ||
    "legalease-local-jwt-secret-change-in-production-32bytes";
  return new TextEncoder().encode(secret);
}
