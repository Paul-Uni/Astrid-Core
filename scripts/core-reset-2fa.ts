/**
 * npm run core:reset-2fa <name>
 *
 * Turns 2FA off for a user, e.g. after a lost phone. Removes their
 * authenticator secret, backup codes and trusted devices, signs them out and
 * disconnects their apps.
 * Asks for a new password with at least 16 characters: the old one may be as
 * short as 8, and without 2FA it would be the only lock.
 * Next login is password-only; they set up 2FA again under Core → Security.
 */
import { resetTwoFactor } from "../src/core/server/accounts";
import { accountArg, askNewPassword, confirm, log, run } from "./lib";

run(async () => {
  const user = await accountArg("npm run core:reset-2fa <name>");

  // Safety check: type the name again
  if (!(await confirm(`Reset 2FA for ${user.name} (id ${user.id})? Type the name to confirm: `, user.name))) {
    console.log("Cancelled, nothing changed.");
    return;
  }

  // The new password first. If it's refused, nothing has changed yet
  console.log("Without 2FA the password is the only lock, so it needs a new one.");
  await resetTwoFactor(user.id, await askNewPassword(), log);
  console.log(`${user.name}: 2FA reset, new password set, signed out. Next login is password-only; set 2FA up again under Security.`);
});
