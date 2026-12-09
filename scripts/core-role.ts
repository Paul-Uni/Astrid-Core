/**
 * npm run core:role <name> <admin|member>
 *
 * Changes a user's role. Takes effect on their next page load.
 */
import { auth } from "../src/core/server/auth";
import { ROLES, checkName, findUserByName, migrate, run, type Role } from "./lib";

run(async () => {
  // Read and check the arguments: name and role
  const [nameArg, roleArg] = process.argv.slice(2).map((a) => a.trim());
  const name = checkName(nameArg, "npm run core:role <name> <admin|member>");
  if (!ROLES.includes(roleArg as Role)) throw new Error("Role must be admin or member.");

  // Find the user
  await migrate();
  const user = await findUserByName(name);
  if (!user) throw new Error(`No user called "${name}". See all with: npm run core:users`);

  // Save the new role
  const ctx = await auth.$context;
  await ctx.internalAdapter.updateUser(user.id, { role: roleArg });
  console.log(`${user.name}: role set to ${roleArg}.`);
});
