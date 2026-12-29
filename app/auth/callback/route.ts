import { NextResponse } from "next/server";
import { createClient } from "@/lib/db/server";
import { dashboardPathForRole, getRoleForUser } from "@/lib/auth/profile";

/**
 * Auth callback — handles password reset or email confirmation links.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const linkType = searchParams.get("type");
  const token = searchParams.get("token");

  if (linkType === "recovery" && token) {
    return NextResponse.redirect(`${origin}/reset-password?token=${encodeURIComponent(token)}`);
  }

  const db = await createClient();
  if (!db) {
    return NextResponse.redirect(`${origin}/auth/error?error=invalid_link`);
  }

  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const role = await getRoleForUser(db, user);
  if (!role) {
    return NextResponse.redirect(`${origin}/auth/error?error=missing_profile`);
  }

  return NextResponse.redirect(`${origin}${dashboardPathForRole(role)}`);
}
