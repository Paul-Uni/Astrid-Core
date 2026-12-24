/** Shared helpers for the core:* scripts. */
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { getMigrations } from "better-auth/db/migration";
import { CORE_GROUPS } from "../src/core/modules";
import { APP_DATA } from "../src/core/server/appData";
import { auth, db } from "../src/core/server/auth";
import { MIN_PASSWORD, findUserIdByPassword, internalEmail } from "../src/core/server/users";

export const ROLES = ["admin", "member"] as const;
export type Role = (typeof ROLES)[number];

/** Create missing tables/columns. Safe to run any number of times. */
export async function migrate() {
  // Refuse databases from before the readable ids (they use random text ids)
  const idType = (db.prepare(`SELECT type FROM pragma_table_info('user') WHERE name = 'id'`).get() as { type?: string } | undefined)?.type;
  if (idType && idType.toLowerCase() !== "integer") {
    throw new Error(
      "This database still uses the old random ids. Move it out of the way (e.g. rename data/core.db to data/core.old.db), then run this command again and re-add your users.",
    );
  }

  // Let Better Auth create or extend its tables
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ ...auth.options, logger: { log: migrationLog } });
  if (toBeCreated.length || toBeAdded.length) {
    await runMigrations();
    console.log(`Database: created ${toBeCreated.length} table(s), extended ${toBeAdded.length}.`);
  }

  // User ids are permanent: a deleted user's number is never given to anyone else
  const converted = keepIdsUnique();
  if (converted) console.log("Database: user ids are now permanent.");

  // User names are unique, ignoring upper/lower case ("Paul" = "paul")
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS user_name_unique ON "user" (name COLLATE NOCASE)`);
  return converted || toBeCreated.length + toBeAdded.length > 0;
}

/**
 * Connected apps store data under the user id, so an id must never come back.
 * Better Auth creates `user.id` as a plain SQLite key, and SQLite then gives
 * the number of a deleted newest user to the next one. With AUTOINCREMENT it
 * remembers the highest number ever used (in its own table sqlite_sequence).
 *
 * SQLite can't add that to an existing table, so this copies the table once,
 * the way sqlite.org/lang_altertable.html describes. It's one transaction: if
 * anything goes wrong, the database stays exactly as it was. Returns whether
 * there was something to do.
 */
function keepIdsUnique() {
  const old = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'user'`).get() as { sql: string };
  if (/autoincrement/i.test(old.sql)) return false;
  const sql = old.sql
    .replace(/^CREATE TABLE "?user"?/i, `CREATE TABLE "user_new"`)
    .replace(/("id" integer not null primary key)/i, "$1 autoincrement");
  if (!/^CREATE TABLE "user_new"/.test(sql) || !/autoincrement/.test(sql)) {
    throw new Error("Can't make the user ids permanent: the user table looks different than expected. Nothing was changed.");
  }

  // Off while the table is swapped, or deleting the old one would delete every
  // password and session with it. Can't be changed inside a transaction.
  db.pragma("foreign_keys = OFF");
  try {
    db.transaction(() => {
      const extras = db
        .prepare(`SELECT sql FROM sqlite_master WHERE tbl_name = 'user' AND type IN ('index', 'trigger') AND sql IS NOT NULL`)
        .all() as { sql: string }[];
      // Numbers of users deleted before today may still stand in the activity log
      const hasLog = db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'audit_log'`).get();
      const used = db
        .prepare(`SELECT max(coalesce((SELECT max(id) FROM "user"), 0), ${hasLog ? "coalesce((SELECT max(user_id) FROM audit_log), 0)" : "0"}) AS id`)
        .get() as { id: number };

      db.exec(sql);
      db.exec(`INSERT INTO "user_new" SELECT * FROM "user"`);
      db.exec(`DROP TABLE "user"`);
      db.exec(`ALTER TABLE "user_new" RENAME TO "user"`);
      for (const extra of extras) db.exec(extra.sql);
      db.prepare(`DELETE FROM sqlite_sequence WHERE name = 'user'`).run();
      db.prepare(`INSERT INTO sqlite_sequence (name, seq) VALUES ('user', ?)`).run(used.id);

      if ((db.pragma("foreign_key_check") as unknown[]).length) throw new Error("Can't make the user ids permanent: broken links in the database. Nothing was changed.");
    }).immediate();
  } finally {
    db.pragma("foreign_keys = ON");
  }
  return true;
}

/**
 * Ask every connected app to delete what it stores about this user. Throws at
 * the first app that doesn't confirm with 204. Repeating it is fine: an app
 * also answers 204 when there's nothing (left) to delete.
 * The request is described in docs/CONNECT-AN-APP.md, "Deleting a user".
 */
export async function deleteAppData(user: { id: string | number; name: string }) {
  for (const { label, href, app } of CORE_GROUPS.flatMap((g) => g.items)) {
    if (!app || !href) continue;
    const stays = `${user.name} was NOT deleted from the website.`;
    const host = APP_DATA[href];
    if (host === null) continue;
    if (!host) throw new Error(`${label} is missing in src/core/server/appData.ts, so its data would stay. ${stays}`);
    const secret = process.env.CORE_APP_SECRET;
    if (!secret) throw new Error(`CORE_APP_SECRET is not set in .env, so ${label} can't be asked to delete its data. ${stays}`);

    let answer: string;
    try {
      const res = await fetch(`http://${host}/internal/users/${Number(user.id)}?name=${encodeURIComponent(user.name)}`, {
        method: "DELETE",
        headers: { "X-Core-Secret": secret },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status === 204) {
        console.log(`${label}: data deleted.`);
        continue;
      }
      answer = `it answered ${res.status} instead of 204`;
    } catch (err) {
      const cause = (err as { cause?: { code?: string } }).cause?.code;
      answer = `no answer from ${host}${cause ? ` (${cause})` : ""}. Is ${label} running?`;
    }
    throw new Error(`${label} didn't confirm that ${user.name}'s data is deleted: ${answer}\n${stays} Run the command again once ${label} answers.`);
  }
}

/**
 * Better Auth's schema check knows that `generateId: "serial"` makes the `user.id`
 * column an integer, but still expects the `userId` columns that point to it
 * (account, session, twoFactor) to be text. It creates them as integer itself,
 * so this warning is a false alarm. Everything else is printed as usual.
 */
const FALSE_ALARM = /^Field userId in table \w+ has a different type in the database\. Expected string but got integer\.$/i;
function migrationLog(level: string, message: string, ...args: unknown[]) {
  if (FALSE_ALARM.test(message)) return;
  const print = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  print(`[Better Auth] ${message}`, ...args);
}

/** Check a user name from the command line: 2–32 letters, digits, - or _. */
export function checkName(name: string | undefined, usage: string): string {
  if (!name) throw new Error(`Usage: ${usage}`);
  if (!/^[a-z0-9_-]{2,32}$/i.test(name)) throw new Error("Name: 2–32 letters, digits, - or _.");
  return name;
}

/** The user with this name (case doesn't matter), or null. */
export async function findUserByName(name: string) {
  const ctx = await auth.$context;
  const found = await ctx.internalAdapter.findUserByEmail(internalEmail(name));
  return found?.user ?? null;
}

/**
 * Ask for a new password: typed twice, hidden. Empty input generates a random
 * one and prints it once. Throws if it's too short, doesn't match, or another
 * user already has it (the password alone decides who you are at login).
 * `min`: 16 characters, or 8 for a user with 2FA on (minPasswordFor in users.ts).
 */
export async function askNewPassword(exceptUserId?: string | number, min = MIN_PASSWORD) {
  // Ask (Enter = generate one)
  let password = await askHidden(`Password (min ${min} chars, Enter = generate one): `);
  if (!password) {
    password = randomBytes(18).toString("base64url");
    console.log(`Generated password (shown only now, save it): ${password}`);
  } else {
    // Typed passwords: minimum length, then typed a second time
    if (password.length < min) throw new Error(`Password too short (min ${min}).`);
    if ((await askHidden("Repeat password: ")) !== password) throw new Error("Passwords don't match.");
  }

  // Must not belong to anyone else
  if (await findUserIdByPassword(password, exceptUserId)) {
    throw new Error("Another user already has this password. Pick a different one.");
  }
  return password;
}

/** Ask a yes/no-style question: returns true only if the answer equals `expected`. */
export async function confirm(question: string, expected: string) {
  process.stdout.write(question);
  const { value } = await lines.next();
  return String(value ?? "").trim() === expected;
}

// Terminal input: one shared reader, with an option to hide what's typed (like `sudo`)
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
let muted = false;
const rlOut = rl as unknown as { _writeToOutput: (s: string) => void };
const write = rlOut._writeToOutput.bind(rl);
rlOut._writeToOutput = (s) => {
  if (!muted) write(s);
};

/** Ask a question without echoing what's typed. */
export async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  muted = true;
  const { value } = await lines.next();
  muted = false;
  process.stdout.write("\n");
  return String(value ?? "");
}

/** Run a script's main(): print errors without a stack trace, always close the prompt. */
export function run(main: () => Promise<unknown>) {
  main()
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    })
    .finally(() => rl.close());
}
