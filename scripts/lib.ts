/** Shared helpers for the core:* scripts. */
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { getMigrations } from "better-auth/db/migration";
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

  // User names are unique, ignoring upper/lower case ("Paul" = "paul")
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS user_name_unique ON "user" (name COLLATE NOCASE)`);
  return toBeCreated.length + toBeAdded.length > 0;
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
 */
export async function askNewPassword(exceptUserId?: string | number) {
  // Ask (Enter = generate one)
  let password = await askHidden(`Password (min ${MIN_PASSWORD} chars, Enter = generate one): `);
  if (!password) {
    password = randomBytes(18).toString("base64url");
    console.log(`Generated password (shown only now, save it): ${password}`);
  } else {
    // Typed passwords: minimum length, then typed a second time
    if (password.length < MIN_PASSWORD) throw new Error(`Password too short (min ${MIN_PASSWORD}).`);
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
