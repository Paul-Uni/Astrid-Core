/** Shared helpers for the core:* scripts. */
import { createInterface } from "node:readline";
import { getMigrations } from "better-auth/db/migration";
import { auth, db } from "../src/core/server/auth";

/** Create missing tables/columns. Safe to run any number of times. */
export async function migrate() {
  // Databases from before the switch to readable ids (Dec 2026) use random text ids,
  // which don't mix with the new numbered rows. Start those over (docs/CORE.md, section 8).
  const idType = (db.prepare(`SELECT type FROM pragma_table_info('user') WHERE name = 'id'`).get() as { type?: string } | undefined)?.type;
  if (idType && idType.toLowerCase() !== "integer") {
    throw new Error(
      "This database still uses the old random ids. Move it out of the way (e.g. rename data/core.db to data/core.old.db), then run this command again and re-add your users.",
    );
  }
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ ...auth.options, logger: { log: migrationLog } });
  if (!toBeCreated.length && !toBeAdded.length) return false;
  await runMigrations();
  console.log(`Database: created ${toBeCreated.length} table(s), extended ${toBeAdded.length}.`);
  return true;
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

/** Ask a question without echoing what's typed (like `sudo`). Call closePrompt() at the end. */
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
let muted = false;
const rlOut = rl as unknown as { _writeToOutput: (s: string) => void };
const write = rlOut._writeToOutput.bind(rl);
rlOut._writeToOutput = (s) => {
  if (!muted) write(s);
};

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
