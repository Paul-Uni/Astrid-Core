/**
 * npm run core:add <name> [admin|member]
 *
 *   npm run core:add paul admin     new admin "paul"
 *   npm run core:add kitty          new member "kitty"
 *
 * Creates a new user and asks for their password (Enter = generate one).
 * Existing users: core:password (new password), core:role (other role),
 * core:delete (remove). Docker: docker compose run --rm setup npm run core:add paul admin
 */
import type { Role } from "../src/core/modules";
import { ROLES, accountByName, addAccount } from "../src/core/server/accounts";
import { askNewPassword, log, migrate, nameArg, run } from "./lib";

run(async () => {
  // Read and check the arguments: name, optional role (default member)
  const name = nameArg("npm run core:add <name> [admin|member]");
  const role = (process.argv[3]?.trim() ?? "member") as Role;
  if (!ROLES.includes(role)) throw new Error("Role must be admin or member.");

  // Make sure the tables exist, and that the name is still free
  await migrate();
  if (accountByName(name)) {
    throw new Error(`"${name}" already exists. Use core:password, core:role or core:delete for existing users.`);
  }

  // Ask for the password (min 16 chars: a new user has no 2FA yet; typed twice, unique)
  const user = await addAccount({ name, role, password: await askNewPassword() }, log);
  console.log(`${name}: created as ${role} (id ${user.id}). Log in at /login, then turn on 2FA under Security.`);
});
