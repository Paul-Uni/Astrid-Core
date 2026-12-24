/**
 * npm run core:reset-2fa <name>
 *
 * Turns 2FA off for a user, e.g. after a lost phone. Removes their
 * authenticator secret, backup codes and trusted devices, and signs them out.
 * Asks for a new password with at least 16 characters: the old one may be as
 * short as 8, and without 2FA it would be the only lock.
 * Next login is password-only; they set up 2FA again under Core → Security.
 */
import { auth, db } from "../src/core/server/auth";
import { askNewPassword, checkName, confirm, findUserByName, migrate, run } from "./lib";

run(async () => {
  // Read the name and find the user
  const name = checkName(process.argv[2]?.trim(), "npm run core:reset-2fa <name>");
  await migrate();
  const user = await findUserByName(name);
  if (!user) throw new Error(`No user called "${name}". See all with: npm run core:users`);

  // Safety check: type the name again
  if (!(await confirm(`Reset 2FA for ${user.name} (id ${user.id})? Type the name to confirm: `, user.name))) {
    console.log("Cancelled, nothing changed.");
    return;
  }

  // The new password first. If it's refused, nothing has changed yet
  console.log("Without 2FA the password is the only lock, so it needs a new one.");
  const password = await askNewPassword(user.id);
  const ctx = await auth.$context;
  await ctx.internalAdapter.updatePassword(user.id, await ctx.password.hash(password));

  // Remove the authenticator secret + backup codes, and every trusted device
  const id = Number(user.id);
  db.prepare(`DELETE FROM "twoFactor" WHERE "userId" = ?`).run(id);
  db.prepare(`DELETE FROM "verification" WHERE "value" = ?`).run(String(id));

  // Mark 2FA as off and sign the user out everywhere
  await ctx.internalAdapter.updateUser(user.id, { twoFactorEnabled: false });
  await ctx.internalAdapter.deleteUserSessions(user.id);

  // Note it in the login activity log (if the site has created the log yet)
  const hasLog = db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'audit_log'`).get();
  if (hasLog) {
    db.prepare(`INSERT INTO audit_log (at, event, user_id, ip, user_agent, detail) VALUES (?, '2fa_reset', ?, 'command line', '', NULL)`).run(Date.now(), id);
  }

  console.log(`${user.name}: 2FA reset, new password set, signed out. Next login is password-only; set 2FA up again under Security.`);
});
