import "server-only";
import { headers } from "next/headers";
import type { Statement } from "better-sqlite3";
import { db } from "./auth";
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
export type AuditEvent =
  | "login" // fully signed in (detail says how: password / totp / backup / trusted device)
  | "password_ok" // right password, 2FA code still to come
  | "password_fail" // wrong password (no user known)
  | "code_fail" // wrong 2FA or backup code
  | "locked_out" // rate limit hit
  | "logout"
  | "2fa_on"
  | "2fa_reset"; // turned off with `npm run core:reset-2fa` (ip "command line")

export type AuditRow = {
  id: number;
  at: number;
  event: AuditEvent;
  userId: number | null;
  userName: string | null;
  ip: string;
  /** Two-letter country code (ISO 3166, e.g. "DE") and city, as Cloudflare saw them. */
  country: string | null;
  city: string | null;
  userAgent: string;
  detail: string | null;
};

/** Rows older than this are deleted. Long enough to spot a pattern, short enough to stay small. */
const KEEP_DAYS = 180;

// Created on first use, so no extra setup step. IF NOT EXISTS: safe on every start.
db.exec(`
  CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    at         INTEGER NOT NULL,
    event      TEXT    NOT NULL,
    user_id    INTEGER,
    ip         TEXT    NOT NULL,
    user_agent TEXT    NOT NULL,
    detail     TEXT
  );
  CREATE INDEX IF NOT EXISTS audit_log_at ON audit_log (at);
  CREATE INDEX IF NOT EXISTS audit_log_user ON audit_log (user_id, at);
`);
// Location columns came later (Dec 2026): add them to older databases once.
const columns = (db.prepare("SELECT name FROM pragma_table_info('audit_log')").all() as { name: string }[]).map(
  (c) => c.name,
);
if (!columns.includes("country")) db.exec("ALTER TABLE audit_log ADD COLUMN country TEXT");
if (!columns.includes("city")) db.exec("ALTER TABLE audit_log ADD COLUMN city TEXT");

const insert = db.prepare(
  "INSERT INTO audit_log (at, event, user_id, ip, country, city, user_agent, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
);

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

/** Write one event. Never throws: a failing log must not break the login. */
export async function audit(event: AuditEvent, userId: string | number | null = null, detail: string | null = null) {
  try {
    const ip = await clientIp();
    const h = await headers();
    const ua = (h.get("user-agent") ?? "").slice(0, 200);
    const { country, city } = location(h);
    const now = Date.now();
    insert.run(now, event, userId === null ? null : Number(userId), ip, country, city, ua, detail);
    if (Math.random() < 0.02) prune.run(now - KEEP_DAYS * 24 * 60 * 60 * 1000);
  } catch (err) {
    console.error("audit log write failed:", err);
  }
}

const SELECT = `
  SELECT a.id, a.at, a.event, a.user_id AS userId, u.name AS userName,
         a.ip, a.country, a.city, a.user_agent AS userAgent, a.detail
  FROM audit_log a LEFT JOIN user u ON u.id = a.user_id`;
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
