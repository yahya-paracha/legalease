import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/config/database";
import { verifySessionToken } from "@/lib/auth/session";
import { dashboardPathForRole } from "@/lib/auth/roles";
import { isRole } from "@/lib/auth/types";

export const config = {
  matcher: ["/api/:path*", "/citizen/:path*", "/lawyer/:path*", "/admin/:path*"],
};

function withCors(response: NextResponse, origin: string | null): NextResponse {
  response.headers.set("Access-Control-Allow-Origin", origin || "*");
  response.headers.set(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, PATCH, DELETE, OPTIONS"
  );
  response.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Accept, X-Requested-With"
  );
  response.headers.set("Access-Control-Max-Age", "86400");
  if (origin) {
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Vary", "Origin");
  }
  return response;
}

/**
 * Server-side route protection & API CORS handler (Next.js 16 "proxy").
 *
 * - Attaches CORS headers and handles `OPTIONS` preflight for `/api/*` (for Flutter Web & mobile).
 * - Verifies the signed HttpOnly `legalease_session` JWT cookie on `/citizen/*`, `/lawyer/*`, `/admin/*`.
 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (pathname.startsWith("/api/")) {
    const origin = request.headers.get("origin");
    if (request.method === "OPTIONS") {
      return withCors(new NextResponse(null, { status: 204 }), origin);
    }
    return withCors(NextResponse.next(), origin);
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const user = await verifySessionToken(token);
  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const isCitizenArea = pathname.startsWith("/citizen");
  const isLawyerArea = pathname.startsWith("/lawyer");
  const isAdminArea = pathname.startsWith("/admin");

  const role = isRole(user.role) ? user.role : null;

  const allowed =
    (isCitizenArea && role === "citizen") ||
    (isLawyerArea && role === "lawyer") ||
    (isAdminArea && role === "admin");

  if (!allowed) {
    const url = request.nextUrl.clone();
    url.pathname = dashboardPathForRole(role);
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}
