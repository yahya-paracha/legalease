/**
 * Structured JSON logger aligned with ISO/IEC 27001 logging hygiene.
 * Automatically redacts sensitive credential fields before emitting.
 */

export type LogLevel = "info" | "warn" | "error";

const REDACTED_KEYS = new Set([
  "password",
  "encrypted_password",
  "token",
  "access_token",
  "authorization",
  "secret",
  "cookie",
]);

function sanitize(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    clean[k] = REDACTED_KEYS.has(k.toLowerCase()) ? "[REDACTED]" : v;
  }
  return clean;
}

function emit(level: LogLevel, scope: string, message: string, meta?: Record<string, unknown>) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message,
    ...(meta ? { meta: sanitize(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const logger = {
  info: (scope: string, message: string, meta?: Record<string, unknown>) =>
    emit("info", scope, message, meta),
  warn: (scope: string, message: string, meta?: Record<string, unknown>) =>
    emit("warn", scope, message, meta),
  error: (scope: string, message: string, meta?: Record<string, unknown>) =>
    emit("error", scope, message, meta),
};
