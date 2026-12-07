/**
 * npm run core:add-user <name> [admin|member]
 *
 *   npm run core:add-user paul admin     new admin "paul" (asks for a password)
 *   npm run core:add-user kitty          new member "kitty"
 *   npm run core:add-user kitty admin    existing user: change role, optionally the password
 *   npm run core:add-user kitty          existing user: set a new password
 *
 * Docker: docker compose run --rm setup npm run core:add-user paul admin
 *
 * The login is password-only: the password decides who you are
 * (src/backend/server/users.ts). So every password must be unique; this script
 * refuses one that already belongs to someone else. Passwords are typed in,
 * never stored in a file.
 */
import { auth } from "../src/backend/server/auth";
import { MIN_PASSWORD, findUserIdByPassword, internalEmail } from "../src/backend/server/users";
import { askHidden, migrate, run } from "./lib";

const ROLES = ["admin", "member"] as const;
type Role = (typeof ROLES)[number];

run(async () => {
  const [name, roleArg] = process.argv.slice(2).map((a) => a.trim());
  if (!name) throw new Error("Usage: npm run core:add-user <name> [admin|member]");
  if (!/^[a-z0-9_-]{2,32}$/i.test(name)) throw new Error("Name: 2–32 letters, digits, - or _.");
  if (roleArg !== undefined && !ROLES.includes(roleArg as Role)) throw new Error("Role must be admin or member.");
  const role = roleArg as Role | undefined;

  await migrate();
  const ctx = await auth.$context;
  const existing = await ctx.internalAdapter.findUserByEmail(internalEmail(name));

  if (existing) {
    if (role) {
      await ctx.internalAdapter.updateUser(existing.user.id, { role });
      console.log(`${name}: role set to ${role}.`);
    }
    const password = await askHidden(
      role ? "New password (leave empty to keep the current one): " : `New password for ${name} (min ${MIN_PASSWORD} chars): `,
    );
    if (!password && role) return;
    await checkPassword(password, existing.user.id);
    await ctx.internalAdapter.updatePassword(existing.user.id, await ctx.password.hash(password));
    // A new password signs out every existing session of that user.
    await ctx.internalAdapter.deleteUserSessions(existing.user.id);
    console.log(`${name}: password updated, all sessions signed out.`);
    return;
  }

  const password = await askHidden(`Password for ${name} (min ${MIN_PASSWORD} chars): `);
  await checkPassword(password);
  const user = await ctx.internalAdapter.createUser(
    { email: internalEmail(name), name, emailVerified: true, role: role ?? "member" },
    { method: "email-password" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(password),
  });
  console.log(`${name}: created as ${role ?? "member"}. Log in at /login, then turn on 2FA under Security.`);
});

async function checkPassword(password: string, exceptUserId?: string) {
  if (password.length < MIN_PASSWORD) throw new Error(`Password too short (min ${MIN_PASSWORD}).`);
  if ((await askHidden("Repeat password: ")) !== password) throw new Error("Passwords don't match.");
  if (await findUserIdByPassword(password, exceptUserId)) {
    throw new Error("Another user already has this password. Pick a different one.");
  }
}
