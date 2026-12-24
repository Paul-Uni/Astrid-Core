/**
 * npm run core:password <name>
 *
 * Sets a new password for an existing user (Enter = generate one) and signs
 * that user out everywhere. At least 16 characters, or 8 if the user has 2FA
 * on. Passwords can't be read back, only replaced:
 * the database stores a one-way hash (docs/CORE.md, section 2).
 */
import { auth } from "../src/core/server/auth";
import { minPasswordFor } from "../src/core/server/users";
import { askNewPassword, checkName, findUserByName, migrate, run } from "./lib";

run(async () => {
  // Read the name and find the user
  const name = checkName(process.argv[2]?.trim(), "npm run core:password <name>");
  await migrate();
  const user = await findUserByName(name);
  if (!user) throw new Error(`No user called "${name}". See all with: npm run core:users`);

  // Ask for the new password (min 16 chars, or 8 with 2FA on; typed twice, unique among the others)
  const password = await askNewPassword(user.id, minPasswordFor(user.id));

  // Store the new hash, then end all of this user's sessions
  const ctx = await auth.$context;
  await ctx.internalAdapter.updatePassword(user.id, await ctx.password.hash(password));
  await ctx.internalAdapter.deleteUserSessions(user.id);

  console.log(`${user.name}: password changed, all sessions signed out.`);
});
