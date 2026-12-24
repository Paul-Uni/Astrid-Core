/**
 * npm run core:password <name>
 *
 * Sets a new password for an existing user (Enter = generate one), signs that
 * user out everywhere and disconnects their apps. At least 16 characters, or 8
 * if the user has 2FA on. Passwords can't be read back, only replaced:
 * the database stores a one-way hash (docs/CORE.md, section 2).
 */
import { setPassword } from "../src/core/server/accounts";
import { minPasswordFor } from "../src/core/server/users";
import { accountArg, askNewPassword, log, run } from "./lib";

run(async () => {
  const user = await accountArg("npm run core:password <name>");

  // Ask for the new password (min 16 chars, or 8 with 2FA on; typed twice, unique among the others)
  await setPassword(user.id, await askNewPassword(minPasswordFor(user.id)), log);
  console.log(`${user.name}: password changed, all sessions signed out, apps disconnected.`);
});
