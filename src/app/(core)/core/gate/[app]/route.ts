import { NextResponse } from "next/server";
import { itemFor, canSee } from "@/core/modules";
import { getSession } from "@/core/server/session";

/**
 * The doorman's question, asked by Caddy (forward_auth in the Caddyfile)
 * before every request to an app such as Tracker: "may this browser in?"
 *
 * - 200 + X-Core-User-Id + X-Core-User: yes, and this is who it is. The id is
 *   the user's permanent number (never given to anyone else, scripts/lib.ts),
 *   the name is for display. Caddy copies these two headers to the app and
 *   drops whatever the browser itself sent.
 * - 401: not signed in. 404: signed in, but no access (or no such app),
 *   the same answer requireAccess() gives for pages.
 *
 * Browsers never reach this route: Caddy answers 404 for /core/gate/*
 * from outside. proxy.ts still runs first and sends a browser without a
 * session cookie to /login, with the address it wanted.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ app: string }> }) {
  const { app } = await params;
  const session = await getSession();
  if (!session) return new NextResponse(null, { status: 401 });
  const item = itemFor(`/core/${app}`);
  if (!item?.app || !canSee(session.user, item)) return new NextResponse(null, { status: 404 });
  return new NextResponse(null, {
    status: 200,
    headers: { "X-Core-User-Id": String(session.user.id), "X-Core-User": session.user.name },
  });
}
