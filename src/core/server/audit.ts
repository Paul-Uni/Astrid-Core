import "server-only";
import { headers } from "next/headers";
import type { Statement } from "better-sqlite3";
import { db } from "./auth";
import { ensureAuditLog, writeLog, type AuditEvent, type Log } from "./auditLog";
import { clientIp } from "./session";

/**
 * Login audit log: one row per login-related event, in the same SQLite file
 * as the accounts. Shown on /core/security. Explained in docs/CORE.md
 * ("Phase 2: audit log").
 *
 * It answers "was that me?": when, from which IP, place and browser someone
 * logged in, and how often a wrong password or code was tried. Only admins see it.
 * Never stored: passwords, codes or anything typed into the form.
 */
export type { AuditEvent } from "./auditLog";

export type AuditRow = {
  id: number;
  at: number;
  event: AuditEvent;
  userId: number | null;
  userName: string | null;
  /** The admin who changed the account, if it was done on the website. */
  actorName: string | null;
  ip: string;
  /** Two-letter country code (ISO 3166, e.g. "DE") and city, as Cloudflare saw them. */
  country: string | null;
  city: string | null;
  userAgent: string;
  detail: string | null;
};

/** Rows older than this are deleted. Long enough to spot a pattern, short enough to stay small. */
const KEEP_DAYS = 180;

// Created on first use, so no extra setup step.
ensureAuditLog();

/**
 * Where a request came from, as Cloudflare saw it: it looks the visitor's IP up
 * in its own location database and adds the answer as request headers
 * (cf-ipcountry always, cf-ipcity with the "Add visitor location headers"
 * Managed Transform, see docs/CORE.md). No extra service, nothing leaves the
 * Pi, and only country + city are kept (no coordinates). Without Cloudflare
 * in front (npm run dev on the PC) there are no such headers: null.
 */
function location(h: Headers) {
  const country = h.get("cf-ipcountry")?.trim().toUpperCase() || null;
  return {
    // "XX" = unknown, "T1" = Tor: no real country.
    country: country && /^[A-Z]{2}$/.test(country) && country !== "XX" && country !== "T1" ? country : null,
    city: utf8(h.get("cf-ipcity")?.trim() || null)?.slice(0, 80) ?? null,
  };
}

/** Cloudflare sends header values as UTF-8 bytes, Node reads them as Latin-1: "MÃ¼nchen" → "München". */
function utf8(value: string | null) {
  if (!value || !/[\u0080-\u00ff]/.test(value)) return value;
  const fixed = Buffer.from(value, "latin1").toString("utf8");
  return fixed.includes("\ufffd") ? value : fixed;
}
const prune = db.prepare("DELETE FROM audit_log WHERE at < ?");

/** Who is asking, from where and with what: the same for every line of one request. */
async function visitor() {
  const h = await headers();
  return { ip: await clientIp(), userAgent: (h.get("user-agent") ?? "").slice(0, 200), ...location(h) };
}

/** Write one event. Never throws: a failing log must not break the login. */
export async function audit(event: AuditEvent, userId: string | number | null = null, detail: string | null = null) {
  writeLog({ event, userId, detail, ...(await visitor()) });
  if (Math.random() < 0.02) prune.run(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
}

/** For src/core/server/accounts.ts: writes account changes made by this admin. */
export async function adminLog(actorId: string | number): Promise<Log> {
  const from = await visitor();
  return (event, userId, detail) => writeLog({ event, userId, actorId, detail, ...from });
}

const SELECT = `
  SELECT a.id, a.at, a.event, a.user_id AS userId, u.name AS userName, b.name AS actorName,
         a.ip, a.country, a.city, a.user_agent AS userAgent, a.detail
  FROM audit_log a LEFT JOIN user u ON u.id = a.user_id LEFT JOIN user b ON b.id = a.actor_id`;
// Prepared on first use, not at import: the query joins Better Auth's `user` table, which a
// fresh database (e.g. `next build` inside Docker) doesn't have until setup has run.
let pageOf: Statement<[number, number]> | undefined;
let countAll: Statement<[]> | undefined;

/** Entries per page on /core/security. */
export const PAGE_SIZE = 15;

/**
 * One page of the log, newest first, for admins (the page checks the role).
 * Includes failed attempts that belong to no account. A page number past the
 * end shows the last page.
 */
export function eventsPage(page: number) {
  pageOf ??= db.prepare<[number, number]>(`${SELECT} ORDER BY a.at DESC, a.id DESC LIMIT ? OFFSET ?`);
  countAll ??= db.prepare<[]>("SELECT COUNT(*) AS n FROM audit_log");
  const total = (countAll.get() as { n: number }).n;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const rows = pageOf.all(PAGE_SIZE, (current - 1) * PAGE_SIZE) as AuditRow[];
  return { rows, total, page: current, pages };
}
