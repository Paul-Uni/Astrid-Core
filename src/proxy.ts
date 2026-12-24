import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/core/server/auth";
import { loginPath } from "@/core/login/next";
import { contentSecurityPolicy } from "@/core/server/securityHeaders";

/**
 * Runs before every page is rendered.
 *
 * Every page: create a fresh random nonce and send the Content Security
 * Policy with it (src/core/server/securityHeaders.ts). Next.js reads the
 * nonce from the request and stamps it onto its own scripts.
 *
 * /core only, the first gate before any private route starts rendering:
 * 1. No session cookie → straight to /login (no database read needed).
 * 2. Otherwise look the session up. Expired or unknown → /login.
 * 3. Valid → let the request through and pass on the refreshed cookie, which
 *    pushes the 30-minute idle timeout forward (src/core/server/auth.ts).
 *
 * The way to /login remembers the address you wanted (?next=…), so you land
 * there after signing in (src/core/login/next.ts).
 *
 * Pages still call requireSession() themselves (src/core/server/session.ts):
 * check where the data is read, never rely on this file alone.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);
  const withCsp = (res: NextResponse) => {
    res.headers.set("Content-Security-Policy", csp);
    return res;
  };

  let refreshed: string[] = [];
  const { pathname } = request.nextUrl;
  if (pathname === "/core" || pathname.startsWith("/core/")) {
    const toLogin = () => withCsp(NextResponse.redirect(new URL(loginPath(wantedAddress(request)), request.url)));
    if (!getSessionCookie(request, { cookiePrefix: "core" })) return toLogin();
    const { headers, response: session } = await auth.api.getSession({
      headers: request.headers,
      returnHeaders: true,
    });
    if (!session) return toLogin();
    refreshed = headers.getSetCookie();
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
  for (const cookie of refreshed) res.headers.append("set-cookie", cookie);
  return res;
}

/**
 * The address the browser asked for. For a request to an app, Caddy asks
 * /core/gate/<app> instead and puts the real address in X-Forwarded-Uri (only
 * trusted there: browsers can't reach the gate). Only opened pages (GET) count.
 */
function wantedAddress(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const viaCaddy = pathname.startsWith("/core/gate/");
  const method = viaCaddy ? request.headers.get("x-forwarded-method") : request.method;
  if (method !== "GET") return null;
  return viaCaddy ? request.headers.get("x-forwarded-uri") : pathname + search;
}

export const config = {
  // Every page, but not static files (_next/static, images, the logo, …):
  // they contain no scripts that run on their own and don't need a policy.
  matcher: ["/((?!_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)"],
};
