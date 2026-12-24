/**
 * npm run core:unlock <name>
 *
 * Unlocks an account: the user can sign in again. Their apps (e.g. Tracker on
 * the desktop) have to be connected again.
 */
import { unlockAccount } from "../src/core/server/accounts";
import { accountArg, log, run } from "./lib";

run(async () => {
  const user = await accountArg("npm run core:unlock <name>");
  unlockAccount(user.id, log);
  console.log(`${user.name}: unlocked. Apps have to be connected again.`);
});
