import { db } from "./auth";

/**
 * The activity log's table and the one function that writes to it. Used by the
 * website (audit.ts adds IP, place and browser) and by the core:* scripts, so
 * a change is logged no matter where it was made. Explained in docs/CORE.md, 12b.
 */
export type AuditEvent =
  | "login" // fully signed in (detail says how: password / totp / backup / trusted device)
  | "password_ok" // right password, 2FA code still to come
  | "password_fail" // wrong password (no user known), or the right one of a locked account
  | "code_fail" // wrong 2FA or backup code (detail "admin": on the Accounts page)
  | "locked_out" // rate limit hit
  | "logout"
  | "2fa_on"
  | "2fa_reset"
  // Account changes: on /core/admin (actor = the admin) or with a core: command
  | "account_add"
  | "account_password"
  | "account_role"
  | "account_lock"
  | "account_unlock"
  | "account_delete"
  | "account_delete_failed"; // a connected app didn't confirm, the account stays

export type LogEntry = {
  event: AuditEvent;
  /** The account it's about. */
  userId?: string | number | null;
  /** The admin who did it, if it wasn't the user. Empty for the command line. */
  actorId?: string | number | null;
  ip: string;
  country?: string | null;
  city?: string | null;
  userAgent?: string;
  detail?: string | null;
};

/** Writes one line about an account change: event, account, detail. */
export type Log = (event: AuditEvent, userId: number, detail?: string | null) => void;

/** Create the table, or add the columns that came later. Safe any number of times. */
export function ensureAuditLog() {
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
  const columns = (db.prepare("SELECT name FROM pragma_table_info('audit_log')").all() as { name: string }[]).map((c) => c.name);
  for (const [name, type] of [["country", "TEXT"], ["city", "TEXT"], ["actor_id", "INTEGER"]] as const) {
    if (!columns.includes(name)) db.exec(`ALTER TABLE audit_log ADD COLUMN ${name} ${type}`);
  }
}

const num = (id: string | number | null | undefined) => (id === null || id === undefined ? null : Number(id));

/** Write one line. Never throws: a failing log must not break the login. */
export function writeLog(e: LogEntry) {
  try {
    db.prepare(
      "INSERT INTO audit_log (at, event, user_id, actor_id, ip, country, city, user_agent, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(Date.now(), e.event, num(e.userId), num(e.actorId), e.ip, e.country ?? null, e.city ?? null, e.userAgent ?? "", e.detail ?? null);
  } catch (err) {
    console.error("audit log write failed:", err);
  }
}
