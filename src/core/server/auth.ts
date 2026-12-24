import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";

/**
 * Better Auth: sessions, password hashing and TOTP 2FA for the private side.
 *
 * Only reached from server code (server actions, layouts, the setup script).
 * There's deliberately no /api/auth route: the browser never talks to Better
 * Auth directly, so the only way in is the /login form's server actions,
 * which add our own rate limit (rateLimit.ts).
 *
 * Env (see .env.example):
 *   BETTER_AUTH_SECRET  signs session cookies; 32+ random bytes, never committed
 *   BETTER_AUTH_URL     public origin, e.g. http://localhost:3000 or https://astridcore.dev
 *   CORE_DB_PATH        SQLite file (default data/core.db)
 */
const dbPath = resolve(process.env.CORE_DB_PATH ?? "data/core.db");
mkdirSync(dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
// WAL: readers don't block the writer. Fine for one process on one disk.
db.pragma("journal_mode = WAL");

/** Is this account locked? (`SELECT *`: also works before core:setup has added the column.) */
export function isLocked(userId: string | number) {
  const user = db.prepare(`SELECT * FROM "user" WHERE id = ?`).get(Number(userId)) as { lockedAt?: number | null } | undefined;
  return Boolean(user?.lockedAt);
}

export const auth = betterAuth({
  appName: "Astrid-Core",
  database: db,
  user: {
    additionalFields: {
      // "admin" sees every /core page; "member" only what modules.ts allows.
      // Changed only by src/core/server/accounts.ts (core: commands, Accounts page).
      // `input: false`: none of Better Auth's own functions accept these from outside.
      role: { type: "string", required: false, defaultValue: "member", input: false },
      // Locked since (ms), or empty. A locked account can't sign in, see databaseHooks.
      lockedAt: { type: "number", required: false, input: false },
      // App logins from before this moment (ms) no longer count. Set by a lock, a
      // new password and a 2FA reset; the apps ask for it (/internal/app-access).
      devicesValidFrom: { type: "number", required: false, input: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    // Accounts are only created by `npm run core:add`. Nobody can register.
    disableSignUp: true,
    // Better Auth's own limit, for its endpoints we don't use. Ours, also the
    // shorter one with 2FA on: users.ts.
    minPasswordLength: 16,
  },
  // Every session is created through here, with or without a 2FA code, so a
  // locked account can't get one, not even with a login that's halfway through.
  databaseHooks: {
    session: {
      create: { before: async (session) => (isLocked(session.userId) ? false : undefined) },
    },
  },
  session: {
    // Idle timeout: a session dies 30 min after its last use. Every request to
    // /core (and the activity ping from IdleGuard) pushes the expiry forward,
    // at most once a minute. Logging in again is quick: trusted devices skip 2FA.
    expiresIn: 60 * 30,
    updateAge: 60,
  },
  advanced: {
    // Readable ids: every table counts up (user 1, 2, 3 …) instead of 32 random
    // characters. Ids aren't secrets; the session *token* is, and that stays random.
    database: { generateId: "serial" },
    cookiePrefix: "core",
    // Secure cookies are only sent over HTTPS (browsers also allow them on localhost).
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  telemetry: { enabled: false },
  plugins: [
    twoFactor({ issuer: "Astrid-Core", trustDeviceMaxAge: 60 * 60 * 24 * 30 }),
    // Lets server actions set the session cookie through next/headers. Must be last.
    nextCookies(),
  ],
});
