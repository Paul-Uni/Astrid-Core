import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { canSee, itemFor } from "@/core/modules";
import { accountById } from "@/core/server/accounts";
import { APPS } from "@/core/server/appData";

/**
 * A connected app's question: "may this account still use you?" For app logins
 * that don't go through the browser, like Tracker on the desktop. Reached as
 * GET http://caddy:8081/app-access/<app>/<user id>, described in
 * docs/CONNECT-AN-APP.md, "May this account still use the app?".
 *
 * - 200 + { id, name, devicesValidFrom }: yes. App logins from before
 *   devicesValidFrom no longer count.
 * - 404 + X-Core-Access: refused: no. Deleted, locked, or no access to this app.
 *   The app signs its user out then, so nothing else here may answer like that:
 *   a 404 without the header only means a wrong address.
 * - 403: wrong secret. 400: not a user id.
 *
 * From outside, Caddy answers 404 for /internal/*. The secret is checked here
 * again, so a mistake in the Caddyfile doesn't open this.
 */
export async function GET(req: Request, { params }: { params: Promise<{ app: string; id: string }> }) {
  const { app, id } = await params;
  const link = Object.hasOwn(APPS, `/core/${app}`) ? APPS[`/core/${app}`] : undefined;
  if (!link || !same(req.headers.get("x-core-secret"), process.env[link.secret])) return answer(403);

  const item = itemFor(`/core/${app}`);
  if (!/^\d{1,15}$/.test(id) || !item?.app) return answer(400);
  const account = accountById(Number(id));
  if (!account || account.lockedAt !== null || !canSee(account, item)) return answer(404, { "X-Core-Access": "refused" });
  return NextResponse.json(
    { id: account.id, name: account.name, devicesValidFrom: new Date(account.devicesValidFrom).toISOString() },
    { headers: NO_STORE },
  );
}

const NO_STORE = { "Cache-Control": "no-store" };
const answer = (status: number, headers?: Record<string, string>) => new NextResponse(null, { status, headers: { ...NO_STORE, ...headers } });

/** Compares without hinting (by its duration) how much of a guess was right. */
function same(given: string | null, expected: string | undefined) {
  if (!given || !expected) return false;
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(given), hash(expected));
}
