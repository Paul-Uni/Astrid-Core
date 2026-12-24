/**
 * npm run core:users
 *
 * Lists all users with id, role, whether 2FA is on and whether they're locked.
 * Never shows passwords: only their one-way hashes are stored, which can't be
 * turned back into text.
 */
import { listAccounts } from "../src/core/server/accounts";
import { migrate, run } from "./lib";

run(async () => {
  // Make sure the tables exist, then load every user
  await migrate();
  const users = listAccounts();

  // Empty database: say how to add the first user
  if (!users.length) {
    console.log("No users yet. Add one with:  npm run core:add <name> [admin|member]");
    return;
  }

  // One row per user
  console.table(
    users.map((u) => ({ id: u.id, name: u.name, role: u.role, "2fa": u.twoFactor ? "on" : "off", status: u.lockedAt ? "locked" : "active" })),
  );
});
