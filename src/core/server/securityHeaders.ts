/**
 * Security headers: instructions the server sends with every response that
 * tell the browser what this site is allowed to do. Explained in docs/CORE.md
 * ("Phase 2: security headers").
 *
 * Two parts:
 * - STATIC_HEADERS are the same on every response (next.config.ts).
 * - The Content Security Policy (CSP) carries a fresh random "nonce" per page
 *   view, so it's built in proxy.ts for each request.
 */

const isDev = process.env.NODE_ENV === "development";
const isHttps = (process.env.BETTER_AUTH_URL ?? "").startsWith("https://");

/**
 * CSP: a whitelist of where scripts, styles, images etc. may come from.
 * Scripts only run if they come from this site AND carry this request's nonce
 * (Next.js adds it to its own scripts automatically). A script someone
 * manages to inject has no valid nonce, so the browser refuses to run it.
 */
export function contentSecurityPolicy(nonce: string) {
  return [
    "default-src 'self'",
    // 'strict-dynamic': scripts that a trusted (nonced) script loads are trusted too.
    // Dev only: React's dev tools use eval() for nicer error stacks.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes (style={{...}}) are used all over the stage and
    // panels. Styles can't run code, so allowing them inline is low risk.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // fetch()/server actions only to this site. Dev: the hot-reload websocket.
    `connect-src 'self'${isDev ? " ws:" : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export const STATIC_HEADERS: { key: string; value: string }[] = [
  // Don't guess file types: a file served as text is never run as a script.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never show this site inside a frame on another site (clickjacking).
  // Old browsers read this; new ones read frame-ancestors in the CSP.
  { key: "X-Frame-Options", value: "DENY" },
  // Links to other sites only see "astridcore.dev", never the full path.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Features this site never uses stay switched off, even for injected code.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  // A page opened from here (or that opens us) can't reach into this window.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HTTPS only, for a year, once the site runs on https://.
  ...(isHttps ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];
