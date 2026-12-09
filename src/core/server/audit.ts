import "server-only";
import { headers } from "next/headers";
import { db } from "./auth";
import { clientIp } from "./session";

/**
 * Login audit log: one row per login-related event, in the same SQLite file
 * as the accounts. Shown on /core/security. Explained in docs/CORE.md
 * ("Phase 2: audit log").
 *
 * It answers "was that me?": when, from which IP and browser someone logged
 * in, and how often a wrong password or code was tried.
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

const insert = db.prepare(
  "INSERT INTO audit_log (at, event, user_id, ip, user_agent, detail) VALUES (?, ?, ?, ?, ?, ?)",
);
const prune = db.prepare("DELETE FROM audit_log WHERE at < ?");

/** Write one event. Never throws: a failing log must not break the login. */
export async function audit(event: AuditEvent, userId: string | number | null = null, detail: string | null = null) {
  try {
    const ip = await clientIp();
    const ua = ((await headers()).get("user-agent") ?? "").slice(0, 200);
    const now = Date.now();
    insert.run(now, event, userId === null ? null : Number(userId), ip, ua, detail);
    if (Math.random() < 0.02) prune.run(now - KEEP_DAYS * 24 * 60 * 60 * 1000);
  } catch (err) {
    console.error("audit log write failed:", err);
  }
}

const SELECT = `
  SELECT a.id, a.at, a.event, a.user_id AS userId, u.name AS userName,
         a.ip, a.user_agent AS userAgent, a.detail
  FROM audit_log a LEFT JOIN user u ON u.id = a.user_id`;
const forUser = db.prepare(`${SELECT} WHERE a.user_id = ? ORDER BY a.at DESC LIMIT ?`);
const all = db.prepare(`${SELECT} ORDER BY a.at DESC LIMIT ?`);

/**
 * Newest first. Members see their own events; admins see everything,
 * including failed attempts that belong to no account.
 */
export function recentEvents(user: { id: string; role?: string | null }, limit = 30): AuditRow[] {
  return (user.role === "admin" ? all.all(limit) : forUser.all(Number(user.id), limit)) as AuditRow[];
}
