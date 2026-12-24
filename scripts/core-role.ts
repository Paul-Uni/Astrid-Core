/**
 * npm run core:role <name> <admin|member>
 *
 * Changes a user's role. Takes effect on their next page load.
 */
import type { Role } from "../src/core/modules";
import { ROLES, setRole } from "../src/core/server/accounts";
import { accountArg, log, nameArg, run } from "./lib";

run(async () => {
  // Read and check the arguments: name and role
  const usage = "npm run core:role <name> <admin|member>";
  nameArg(usage);
  const role = process.argv[3]?.trim() as Role;
  if (!ROLES.includes(role)) throw new Error("Role must be admin or member.");

  const user = await accountArg(usage);
  setRole(user.id, role, log);
  console.log(`${user.name}: role set to ${role}.`);
});
