import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { ZodError } from "zod";

/**
 * Standardized ISO-compliant HTTP response helpers with request correlation IDs
 * and explicit Cache-Control headers.
 */
function baseHeaders(cacheControl = "no-store"): Record<string, string> {
  return {
    "X-Request-Id": crypto.randomUUID(),
    "Cache-Control": cacheControl,
  };
}

export function apiOk<T extends Record<string, unknown>>(
  payload: T,
  status = 200,
  cacheControl = "no-store"
): NextResponse {
  return NextResponse.json(payload, {
    status,
    headers: baseHeaders(cacheControl),
  });
}

export function apiError(message: string, status = 500, code?: string): NextResponse {
  return NextResponse.json(
    {
      error: message,
      ...(code ? { code } : {}),
    },
    { status, headers: baseHeaders() }
  );
}

export function apiUnauthorized(message = "Unauthorized"): NextResponse {
  return apiError(message, 401, "UNAUTHORIZED");
}

export function apiServiceUnavailable(
  message = "Database is not configured. Set DATABASE_URL."
): NextResponse {
  return apiError(message, 503, "SERVICE_UNAVAILABLE");
}

export function apiValidationError(err: ZodError): NextResponse {
  const first = err.issues[0];
  return NextResponse.json(
    {
      error: first?.message ?? "Invalid request payload",
      code: "VALIDATION_ERROR",
      issues: err.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    },
    { status: 400, headers: baseHeaders() }
  );
}
