"use client";

import type { AuthUser } from "@/lib/auth/session";
import type { Profile } from "@/lib/auth/types";

export interface BrowserAuthResponse {
  user: AuthUser | null;
  profile: Profile | null;
}

/**
 * Fetches the current authenticated user & profile from `/api/auth/me`.
 */
export async function fetchCurrentAuth(): Promise<BrowserAuthResponse> {
  try {
    const res = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return { user: null, profile: null };
    const data = await res.json();
    return {
      user: data.user ?? null,
      profile: data.profile ?? null,
    };
  } catch {
    return { user: null, profile: null };
  }
}

/**
 * Signs out the current user via `/api/auth/logout`.
 */
export async function logoutClient(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });
}

/**
 * Updates the current user's profile via `/api/auth/profile`.
 */
export async function updateOwnProfile(
  updates: Partial<Profile> & Record<string, unknown>
): Promise<{ ok: boolean; profile?: Profile; error?: string }> {
  const res = await fetch("/api/auth/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(updates),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data.error ?? "Failed to update profile" };
  }
  return { ok: true, profile: data.profile };
}

/**
 * Updates the current user's password via `/api/auth/password`.
 */
export async function updateOwnPassword(
  password: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("/api/auth/password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data.error ?? "Failed to update password" };
  }
  return { ok: true };
}
