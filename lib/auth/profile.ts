import { cache } from "react";
import type { AuthUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { type Profile } from "@/lib/auth/types";
import { getProfileForUser } from "@/lib/auth/roles";

export * from "@/lib/auth/roles";

export interface AuthState {
  user: AuthUser | null;
  profile: Profile | null;
}

/**
 * Server-side session + profile lookup for Server Components and Server
 * Actions. Deduplicated per-request via React `cache()` so nested layouts and
 * pages never perform redundant database round trips.
 */
export const getAuthState = cache(async (): Promise<AuthState> => {
  const db = await createClient();
  if (!db) return { user: null, profile: null };

  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) return { user: null, profile: null };

  const profile = await getProfileForUser(db, user.id);
  return { user, profile };
});
