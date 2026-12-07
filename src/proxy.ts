import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * First, cheap gate in front of /core: no session cookie → straight to /login,
 * before any private route even starts rendering.
 *
 * This only checks that a cookie *exists*. Whether it's valid is checked
 * against the database by requireSession() in every /core layout, page and
 * action (src/core/server/session.ts). Never rely on this file alone.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request, { cookiePrefix: "core" })) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/core", "/core/:path*"],
};
