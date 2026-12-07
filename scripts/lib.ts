/** Shared helpers for the core:* scripts. */
import { createInterface } from "node:readline";
import { getMigrations } from "better-auth/db/migration";
import { auth } from "../src/backend/server/auth";

/** Create missing tables/columns. Safe to run any number of times. */
export async function migrate() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  if (!toBeCreated.length && !toBeAdded.length) return false;
  await runMigrations();
  console.log(`Database: created ${toBeCreated.length} table(s), extended ${toBeAdded.length}.`);
  return true;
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
