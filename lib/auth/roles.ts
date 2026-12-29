import type { DbClient } from "@/lib/db/client";
import type { AuthUser } from "@/lib/auth/session";
import { TtlCache } from "@/lib/core/cache";
import {
  DASHBOARD_PATH,
  type Profile,
  type Role,
  isRole,
} from "@/lib/auth/types";

const profileCache = new TtlCache<Profile>(30_000, 500);

export function invalidateProfileCache(userId?: string): void {
  if (userId) {
    profileCache.delete(userId);
  } else {
    profileCache.clear();
  }
}

/** Dashboard path for a given role (citizen/lawyer/admin). */
export function dashboardPathForRole(role: Role | null | undefined): string {
  if (role && DASHBOARD_PATH[role]) return DASHBOARD_PATH[role];
  return "/login";
}

/** Load a user's profile row from PostgreSQL `profiles` (short TTL cached across navigations). */
export async function getProfileForUser(
  db: DbClient,
  userId: string,
  bypassCache = false
): Promise<Profile | null> {
  if (!bypassCache) {
    const cached = profileCache.get(userId);
    if (cached) return cached;
  }

  const { data } = await db
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (!data || !isRole(data.role)) return null;

  const profile = data as Profile;
  profileCache.set(userId, profile);
  return profile;
}

/** Resolve a user's role, preferring the DB profile over signup metadata. */
export async function getRoleForUser(
  db: DbClient,
  user: AuthUser
): Promise<Role | null> {
  const profile = await getProfileForUser(db, user.id);
  if (profile) return profile.role;

  const metadataRole = user.user_metadata?.role ?? user.role;
  return isRole(metadataRole) ? metadataRole : null;
}
