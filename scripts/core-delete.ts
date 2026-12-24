/**
 * npm run core:delete <name>
 *
 * Deletes a user for good: their data in the connected apps (Tracker), then
 * account (password), sessions, 2FA and trusted devices. If an app doesn't
 * confirm, the account stays and you can run it again. Only works in Docker
 * while the website is running, because its Caddy passes the request on to the
 * apps: docker compose run --rm setup npm run core:delete kitty
 *
 * Asks you to type the name again first. Their lines in the login
 * activity log stay, so you can still see what happened.
 */
import { deleteAccount } from "../src/core/server/accounts";
import { accountArg, confirm, log, run } from "./lib";

run(async () => {
  const user = await accountArg("npm run core:delete <name>");

  // Safety check: type the name again
  if (!(await confirm(`Delete ${user.name} (id ${user.id}, ${user.role}) and their data in all connected apps? Type the name to confirm: `, user.name))) {
    console.log("Cancelled, nothing deleted.");
    return;
  }

  // The apps first: this throws, and the account stays, if one doesn't confirm
  const { apps } = await deleteAccount(user.id, log);
  for (const app of apps) console.log(`${app}: data deleted.`);
  console.log(`${user.name}: deleted.`);
});
