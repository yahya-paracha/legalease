import { SignJWT, jwtVerify } from "jose";
import { getJwtSecretBytes, SESSION_COOKIE_NAME } from "@/lib/config/database";

export interface AuthUser {
  id: string;
  email: string;
  role?: string;
  user_metadata: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
  email_confirmed_at?: string | null;
  created_at?: string;
  last_sign_in_at?: string | null;
}

export interface AuthSession {
  access_token: string;
  token_type: "bearer";
  expires_at: number;
  user: AuthUser;
}

const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days

export async function signSessionToken(user: AuthUser): Promise<{
  token: string;
  expiresAt: number;
}> {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + SESSION_DURATION_SECONDS;

  const token = await new SignJWT({
    sub: user.id,
    email: user.email,
    role: user.role ?? (user.user_metadata?.role as string | undefined) ?? "citizen",
    user_metadata: user.user_metadata ?? {},
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(expiresAt)
    .sign(getJwtSecretBytes());

  return { token, expiresAt };
}

export async function verifySessionToken(token: string): Promise<AuthUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes());
    const id = typeof payload.sub === "string" ? payload.sub : null;
    const email = typeof payload.email === "string" ? payload.email : null;
    if (!id || !email) return null;

    const userMetadata =
      payload.user_metadata && typeof payload.user_metadata === "object"
        ? (payload.user_metadata as Record<string, unknown>)
        : {};
    const role =
      typeof payload.role === "string"
        ? payload.role
        : typeof userMetadata.role === "string"
          ? userMetadata.role
          : "citizen";

    return {
      id,
      email,
      role,
      user_metadata: { ...userMetadata, role },
      app_metadata: { provider: "email", providers: ["email"] },
    };
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  };
}
