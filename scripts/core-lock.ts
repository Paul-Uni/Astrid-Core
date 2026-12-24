/**
 * npm run core:lock <name>
 *
 * Locks an account: signed out everywhere (trusted devices too), no new
 * logins, and connected apps stop syncing. An app that's offline finds out
 * when it's back online. Undo with core:unlock.
 */
import { lockAccount } from "../src/core/server/accounts";
import { accountArg, log, run } from "./lib";

run(async () => {
  const user = await accountArg("npm run core:lock <name>");
  lockAccount(user.id, log);
  console.log(`${user.name}: locked, signed out everywhere. Undo: npm run core:unlock ${user.name}`);
});
