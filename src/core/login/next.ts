/**
 * Where to go after the login: /login?next=/core/tracker/app/connect?code=…
 *
 * The address comes from the browser, so anyone can put anything in it (a link
 * to /login?next=https://evil.example would be an "open redirect"). safeNext()
 * is therefore called again right before every redirect, never only when the
 * address is written into the page. Explained in docs/CORE.md, section 3.
 */
const HOME = "/core";

/** The target if it's a normal page under /core/ on this site, otherwise /core. */
export function safeNext(target: unknown): string {
  if (typeof target !== "string" || target.length > 2000 || !target.startsWith("/core/")) return HOME;
  // "//" and "\" can turn a path into another site; control characters get dropped by browsers.
  if (target.includes("//") || /[\\\s\x00-\x1f\x7f]/.test(target)) return HOME;

  let path: string;
  try {
    // Already in its final form: no "..", no "#", nothing the browser would rewrite.
    const url = new URL(target, "http://localhost");
    if (url.origin !== "http://localhost" || url.pathname + url.search !== target) return HOME;
    path = decodeURIComponent(url.pathname);
  } catch {
    return HOME;
  }
  // The same with %-codes read, so "%67ate" or "%2e%2e%2f" can't hide anything.
  // A "%" that is still there would be a second layer.
  if (/[\\%\x00-\x1f\x7f]|\/\/|\/\.{1,2}(\/|$)/.test(path)) return HOME;
  // Not for people: the gate, and the apps' own APIs (/core/tracker/api/).
  if (/^\/core\/(gate|[^/]+\/api)(\/|$)/i.test(path)) return HOME;
  return target;
}

/** The /login address that leads back to `target`. Plain /login if that's /core anyway. */
export function loginPath(target: string | null | undefined): string {
  const next = safeNext(target);
  return next === HOME ? "/login" : `/login?next=${encodeURIComponent(next)}`;
}
