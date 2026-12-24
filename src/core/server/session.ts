import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { canSee, itemFor } from "@/core/modules";
import { auth } from "./auth";

/**
 * Current session or null. Cached per request, so layout + page share one DB read.
 * Read-only: pages can't set cookies, so extending the session (idle timeout)
 * happens in proxy.ts and in keepAlive() instead.
 */
export const getSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers(), query: { disableRefresh: true } });
  // Locking deletes all sessions. This also catches one that was created in that very moment.
  return session?.user.lockedAt ? null : session;
});

/**
 * The real gate. Every /core layout, page and server action calls this
 * before it touches anything private. proxy.ts only checks that a session
 * cookie exists (cheap, early); this checks that the session is valid.
 */
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/**
 * requireSession() plus: may this user see this page (modules.ts `allow`)?
 * No → 404, the same answer as for a page that doesn't exist, so a member
 * can't even tell which admin pages there are. A page missing from the
 * registry counts as admin-only.
 */
export async function requireAccess(href: `/core${string}`) {
  const session = await requireSession();
  const item = itemFor(href) ?? {};
  if (!canSee(session.user, item)) notFound();
  return session;
}

/** Client IP as seen through Cloudflare Tunnel (cf-connecting-ip), else the proxy chain. */
export async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
