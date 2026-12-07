import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

/** Current session or null. Cached per request, so layout + page share one DB read. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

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

/** Client IP as seen through Cloudflare Tunnel (cf-connecting-ip), else the proxy chain. */
export async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
