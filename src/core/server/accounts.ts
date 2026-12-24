import { randomBytes } from "node:crypto";
import { CORE_GROUPS, type Role } from "../modules";
import { APPS, APPS_URL } from "./appData";
import type { Log } from "./auditLog";
import { auth, db } from "./auth";
import { MIN_PASSWORD, findUserIdByPassword, internalEmail, minPasswordFor } from "./users";

/**
 * Everything that changes an account, in one place. Two ways lead here: the
 * core:* scripts and the Accounts page (/core/admin). They only ask the
 * questions; the rules (last admin, password length, who gets signed out)
 * are here, so both follow the same ones. Explained in docs/CORE.md, section 7.
 *
 * Nothing here checks who is asking. The page does that in src/core/admin/actions.ts.
 */

/** A refusal with a message that may be shown to the admin. */
export class AccountError extends Error {}

export const ROLES = ["admin", "member"] as const satisfies readonly Role[];

export type Account = {
  id: number;
  name: string;
  role: Role;
  twoFactor: boolean;
  /** When the account was locked (ms), or null. */
  lockedAt: number | null;
  /** App logins from before this moment no longer count (ms). */
  devicesValidFrom: number;
};

type UserRow = {
  id: number;
  name: string;
  role: string | null;
  twoFactorEnabled: number | null;
  createdAt: string | number;
  lockedAt?: number | null;
  devicesValidFrom?: number | null;
};

function toAccount(u: UserRow): Account {
  return {
    id: u.id,
    name: u.name,
    role: u.role === "admin" ? "admin" : "member",
    twoFactor: Boolean(u.twoFactorEnabled),
    lockedAt: u.lockedAt ?? null,
    // Nothing has reset it yet: valid since the account exists
    devicesValidFrom: u.devicesValidFrom ?? new Date(u.createdAt).getTime(),
  };
}

export function listAccounts(): Account[] {
  return (db.prepare(`SELECT * FROM "user" ORDER BY id`).all() as UserRow[]).map(toAccount);
}

export function accountById(id: number): Account | null {
  const row = db.prepare(`SELECT * FROM "user" WHERE id = ?`).get(id) as UserRow | undefined;
  return row ? toAccount(row) : null;
}

/** By name; upper/lower case doesn't matter. */
export function accountByName(name: string): Account | null {
  const row = db.prepare(`SELECT * FROM "user" WHERE name = ? COLLATE NOCASE`).get(name) as UserRow | undefined;
  return row ? toAccount(row) : null;
}

function existing(id: number) {
  const account = accountById(id);
  if (!account) throw new AccountError("This account doesn't exist any more.");
  return account;
}

/** User names: 2–32 letters, digits, - or _. */
export function validName(name: string) {
  return /^[a-z0-9_-]{2,32}$/i.test(name);
}

/** Refuses to take away the last admin who can still sign in. Call it inside the transaction that does it. */
function keepAnAdmin(account: Account) {
  if (account.role !== "admin" || account.lockedAt !== null) return;
  const { n } = db
    .prepare(`SELECT count(*) AS n FROM "user" WHERE role = 'admin' AND "lockedAt" IS NULL AND id <> ?`)
    .get(account.id) as { n: number };
  if (n === 0) throw new AccountError(`${account.name} is the last admin who can sign in. Make someone else an admin first.`);
}

export const generatePassword = () => randomBytes(18).toString("base64url");

/** The password if it may be used, hashed. Refuses short ones and ones that belong to someone else. */
async function hashNew(password: string, min: number, exceptUserId?: number) {
  if (password.length < min) throw new AccountError(`Password too short (min ${min}).`);
  if (password.length > 128) throw new AccountError("Password too long (max 128).");
  // The password alone decides who you are at login
  if (await findUserIdByPassword(password, exceptUserId)) {
    throw new AccountError("Another user already has this password. Pick a different one.");
  }
  return (await auth.$context).password.hash(password);
}

/** All of a user's browsers signed out, and a login that waits for its 2FA code cancelled. */
function signOutEverywhere(id: number) {
  db.prepare(`DELETE FROM "session" WHERE "userId" = ?`).run(id);
  db.prepare(`DELETE FROM "verification" WHERE "value" = ? AND identifier LIKE '2fa-%' AND identifier NOT LIKE '2fa-attempts-%'`).run(String(id));
}

/** Trusted devices are rows of their own: a random name, with the user id as value. */
function forgetTrustedDevices(id: number) {
  db.prepare(`DELETE FROM "verification" WHERE "value" = ? AND identifier LIKE 'trust-device-%'`).run(String(id));
}

/** Connected apps (e.g. Tracker on the desktop) have to be connected again. */
function disconnectApps(id: number) {
  db.prepare(`UPDATE "user" SET "devicesValidFrom" = ? WHERE id = ?`).run(Date.now(), id);
}

/** New account. It has no 2FA yet, so the password needs the full length. */
export async function addAccount(input: { name: string; role: Role; password: string }, log: Log) {
  const { name, role, password } = input;
  if (!validName(name)) throw new AccountError("Name: 2–32 letters, digits, - or _.");
  if (!ROLES.includes(role)) throw new AccountError("Role must be admin or member.");
  if (accountByName(name)) throw new AccountError(`"${name}" already exists.`);
  const hash = await hashNew(password, MIN_PASSWORD);

  // The user row, then the account row holding the password hash
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser(
    { email: internalEmail(name), name, emailVerified: true, role },
    { method: "email-password" },
  );
  await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: String(user.id), password: hash });
  const id = Number(user.id);
  log("account_add", id, role);
  return existing(id);
}

const storePassword = (id: number, hash: string) =>
  db.prepare(`UPDATE "account" SET password = ? WHERE "userId" = ? AND "providerId" = 'credential'`).run(hash, id);

/** New password: signs the user out everywhere and disconnects their apps. */
export async function setPassword(id: number, password: string, log: Log) {
  const account = existing(id);
  const hash = await hashNew(password, minPasswordFor(id), id);
  db.transaction(() => {
    storePassword(id, hash);
    signOutEverywhere(id);
    disconnectApps(id);
  }).immediate();
  log("account_password", id);
  return account;
}

/** Takes effect with the user's next page load. */
export function setRole(id: number, role: Role, log: Log) {
  if (!ROLES.includes(role)) throw new AccountError("Role must be admin or member.");
  const account = db
    .transaction(() => {
      const account = existing(id);
      if (role !== "admin") keepAnAdmin(account);
      db.prepare(`UPDATE "user" SET role = ? WHERE id = ?`).run(role, id);
      return account;
    })
    .immediate();
  log("account_role", id, role);
  return account;
}

/**
 * 2FA off, e.g. after a lost phone: removes the authenticator secret, backup
 * codes and trusted devices, signs out, disconnects apps. Needs a new password
 * with the full length: without 2FA it's the only lock.
 */
export async function resetTwoFactor(id: number, password: string, log: Log) {
  const account = existing(id);
  const hash = await hashNew(password, MIN_PASSWORD, id);
  db.transaction(() => {
    storePassword(id, hash);
    db.prepare(`DELETE FROM "twoFactor" WHERE "userId" = ?`).run(id);
    db.prepare(`UPDATE "user" SET "twoFactorEnabled" = 0 WHERE id = ?`).run(id);
    signOutEverywhere(id);
    forgetTrustedDevices(id);
    disconnectApps(id);
  }).immediate();
  log("2fa_reset", id);
  return account;
}

/**
 * Lock: signed out everywhere, no new logins (the check is in auth.ts, where
 * every session is created), and connected apps stop syncing.
 */
export function lockAccount(id: number, log: Log) {
  const account = db
    .transaction(() => {
      const account = existing(id);
      if (account.lockedAt !== null) throw new AccountError(`${account.name} is already locked.`);
      keepAnAdmin(account);
      db.prepare(`UPDATE "user" SET "lockedAt" = ? WHERE id = ?`).run(Date.now(), id);
      signOutEverywhere(id);
      forgetTrustedDevices(id);
      disconnectApps(id);
      return account;
    })
    .immediate();
  log("account_lock", id);
  return account;
}

/** Logins work again. Apps have to be connected again (devicesValidFrom stays). */
export function unlockAccount(id: number, log: Log) {
  const account = existing(id);
  if (account.lockedAt === null) throw new AccountError(`${account.name} isn't locked.`);
  db.prepare(`UPDATE "user" SET "lockedAt" = NULL WHERE id = ?`).run(id);
  log("account_unlock", id);
  return account;
}

/**
 * Delete for good: first the data in the connected apps, then the account. If
 * an app doesn't confirm, the account stays and it can be tried again. The
 * user's lines in the activity log stay.
 */
export async function deleteAccount(id: number, log: Log) {
  const account = existing(id);
  keepAnAdmin(account);
  let apps: string[];
  try {
    apps = await deleteAppData(account);
  } catch (err) {
    log("account_delete_failed", id, account.name);
    throw err;
  }
  db.transaction(() => {
    keepAnAdmin(existing(id));
    signOutEverywhere(id);
    forgetTrustedDevices(id);
    db.prepare(`DELETE FROM "twoFactor" WHERE "userId" = ?`).run(id);
    db.prepare(`DELETE FROM "account" WHERE "userId" = ?`).run(id);
    db.prepare(`DELETE FROM "user" WHERE id = ?`).run(id);
  }).immediate();
  log("account_delete", id, account.name);
  return { account, apps };
}

/**
 * Ask every connected app to delete what it stores about this user. Throws at
 * the first app that doesn't confirm with 204. Repeating it is fine: an app
 * also answers 204 when there's nothing (left) to delete. Returns the names of
 * the apps that confirmed. docs/CONNECT-AN-APP.md, "Deleting a user".
 */
async function deleteAppData(user: Account) {
  const confirmed: string[] = [];
  for (const { label, href, app } of CORE_GROUPS.flatMap((g) => g.items)) {
    if (!app || !href) continue;
    const stays = `${user.name} was NOT deleted from the website.`;
    const link = APPS[href];
    if (!link) throw new AccountError(`${label} is missing in src/core/server/appData.ts, so its data would stay. ${stays}`);
    if (!link.storesUsers) continue;
    const secret = process.env[link.secret];
    if (!secret) throw new AccountError(`${link.secret} is not set in .env, so ${label} can't be asked to delete its data. ${stays}`);

    let answer: string;
    try {
      const res = await fetch(`${APPS_URL}/app-data/${href.split("/").pop()}/${user.id}?name=${encodeURIComponent(user.name)}`, {
        method: "DELETE",
        headers: { "X-Core-Secret": secret },
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 204) {
        confirmed.push(label);
        continue;
      }
      answer = res.status === 502 ? `it isn't running (502).` : `it answered ${res.status} instead of 204.`;
    } catch (err) {
      const cause = (err as { cause?: { code?: string } }).cause?.code;
      answer = `no answer from ${new URL(APPS_URL).host}${cause ? ` (${cause})` : ""}. Is the website's Caddy running?`;
    }
    throw new AccountError(`${label} didn't confirm that ${user.name}'s data is deleted: ${answer} ${stays} Try again once ${label} answers.`);
  }
  return confirmed;
}
