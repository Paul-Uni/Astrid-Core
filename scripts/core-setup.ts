/**
 * npm run core:setup                 create/update the database tables, list users
 * npm run core:setup -- <name>       also add user <name>, or set a new password for them
 * npm run core:setup -- <name> --role admin|member
 *                                    …and set their role (new users default to member)
 *
 * In Docker:  docker compose run --rm setup                 (tables + list)
 *             docker compose run --rm setup npm run core:setup -- <name>
 *
 * The login is password-only: the password decides who you are
 * (src/core/server/users.ts). So every password must be unique; this script
 * refuses one that already belongs to someone else. Passwords are typed in,
 * never stored in a file.
 */
import { createInterface } from "node:readline";
import { getMigrations } from "better-auth/db/migration";
import { auth } from "../src/core/server/auth";
import { MIN_PASSWORD, findUserIdByPassword, internalEmail } from "../src/core/server/users";

// One readline for all questions, with typed characters not echoed (like `sudo`).
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
let muted = false;
const rlOut = rl as unknown as { _writeToOutput: (s: string) => void };
const write = rlOut._writeToOutput.bind(rl);
rlOut._writeToOutput = (s) => {
  if (!muted) write(s);
};

async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  muted = true;
  const { value } = await lines.next();
  muted = false;
  process.stdout.write("\n");
  return String(value ?? "");
}

async function main() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  if (toBeCreated.length || toBeAdded.length) {
    await runMigrations();
    console.log(`Database: created ${toBeCreated.length} table(s), extended ${toBeAdded.length}.`);
  } else {
    console.log("Database: up to date.");
  }

  const ctx = await auth.$context;
  const args = process.argv.slice(2);
  const roleAt = args.indexOf("--role");
  const role = roleAt >= 0 ? args[roleAt + 1] : undefined;
  const positional = args.filter((a, i) => !a.startsWith("--") && !(roleAt >= 0 && i === roleAt + 1));
  const name = positional[0]?.trim();

  if (!name) {
    const users = await ctx.internalAdapter.listUsers();
    console.log(
      users.length
        ? `Users: ${users.map((u) => `${u.name} (${(u as { role?: string }).role ?? "member"})`).join(", ")}`
        : "No users yet.",
    );
    console.log("Add one with:  npm run core:setup -- <name> [--role admin|member]");
    return;
  }
  if (!/^[a-z0-9_-]{2,32}$/i.test(name)) throw new Error("Name: 2–32 letters, digits, - or _.");
  if (role !== undefined && role !== "admin" && role !== "member") throw new Error("Role must be admin or member.");

  const email = internalEmail(name);
  const existing = await ctx.internalAdapter.findUserByEmail(email);

  if (existing && role) {
    await ctx.internalAdapter.updateUser(existing.user.id, { role });
    console.log(`${name}: role set to ${role}.`);
    const again = await askHidden("New password (leave empty to keep the current one): ");
    if (!again) return;
    return setPassword(existing.user.id, name, again);
  }

  const password = await askHidden(`Password for ${name} (min ${MIN_PASSWORD} chars): `);
  if (existing) return setPassword(existing.user.id, name, password);

  await checkPassword(password);
  const hash = await ctx.password.hash(password);
  {
    const user = await ctx.internalAdapter.createUser(
      { email, name, emailVerified: true, role: role ?? "member" },
      { method: "email-password" },
    );
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password: hash,
    });
    console.log(`${name}: created as ${role ?? "member"}. Log in at /login, then turn on 2FA under Security.`);
  }
}

async function checkPassword(password: string, exceptUserId?: string) {
  if (password.length < MIN_PASSWORD) throw new Error("Password too short.");
  if ((await askHidden("Repeat password: ")) !== password) throw new Error("Passwords don't match.");
  if (await findUserIdByPassword(password, exceptUserId)) {
    throw new Error("Another user already has this password. Pick a different one.");
  }
}

async function setPassword(userId: string, name: string, password: string) {
  await checkPassword(password, userId);
  const ctx = await auth.$context;
  await ctx.internalAdapter.updatePassword(userId, await ctx.password.hash(password));
  // A new password signs out every existing session of that user.
  await ctx.internalAdapter.deleteUserSessions(userId);
  console.log(`${name}: password updated, all sessions signed out.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => rl.close());
