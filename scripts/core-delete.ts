/**
 * npm run core:delete <name>
 *
 * Deletes a user for good: their data in the connected apps (Tracker), then
 * account (password), sessions, 2FA and trusted devices. If an app doesn't
 * confirm, the account stays and you can run it again. Only works in Docker,
 * where the apps are: docker compose run --rm setup npm run core:delete kitty
 *
 * Asks you to type the name again first. Their lines in the login
 * activity log stay, so you can still see what happened.
 */
import { auth, db } from "../src/core/server/auth";
import { checkName, confirm, deleteAppData, findUserByName, migrate, run } from "./lib";

run(async () => {
  // Read the name and find the user
  const name = checkName(process.argv[2]?.trim(), "npm run core:delete <name>");
  await migrate();
  const user = await findUserByName(name);
  if (!user) throw new Error(`No user called "${name}". See all with: npm run core:users`);

  // Safety check: type the name again
  const role = (user as { role?: string | null }).role ?? "member";
  if (!(await confirm(`Delete ${user.name} (id ${user.id}, ${role}) and their data in all connected apps? Type the name to confirm: `, user.name))) {
    console.log("Cancelled, nothing deleted.");
    return;
  }

  // The apps first: this throws, and the account stays, if one doesn't confirm
  await deleteAppData(user);

  // Remove 2FA and trusted-device entries, then the user with its account and sessions
  db.prepare(`DELETE FROM "twoFactor" WHERE "userId" = ?`).run(Number(user.id));
  db.prepare(`DELETE FROM "verification" WHERE "value" = ?`).run(String(user.id));
  const ctx = await auth.$context;
  await ctx.internalAdapter.deleteUser(user.id);

  console.log(`${user.name}: deleted.`);
});
