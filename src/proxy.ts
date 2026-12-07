import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/backend/server/auth";

/**
 * First gate in front of /core, before any private route starts rendering.
 *
 * 1. No session cookie → straight to /login (no database read needed).
 * 2. Otherwise look the session up. Expired or unknown → /login.
 * 3. Valid → let the request through and pass on the refreshed cookie, which
 *    pushes the 30-minute idle timeout forward (src/backend/server/auth.ts).
 *
 * Pages still call requireSession() themselves (src/backend/server/session.ts):
 * check where the data is read, never rely on this file alone.
 */
export async function proxy(request: NextRequest) {
  const toLogin = () => NextResponse.redirect(new URL("/login", request.url));
  if (!getSessionCookie(request, { cookiePrefix: "core" })) return toLogin();

  const { headers, response: session } = await auth.api.getSession({
    headers: request.headers,
    returnHeaders: true,
  });
  if (!session) return toLogin();

  const res = NextResponse.next();
  for (const cookie of headers.getSetCookie()) res.headers.append("set-cookie", cookie);
  return res;
}

export const config = {
  matcher: ["/core", "/core/:path*"],
};
