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
import { auth } from "../src/core/server/auth";
import { internalEmail } from "../src/core/server/users";
import { ROLES, askNewPassword, checkName, findUserByName, migrate, run, type Role } from "./lib";

run(async () => {
  // Read and check the arguments: name, optional role (default member)
  const [nameArg, roleArg] = process.argv.slice(2).map((a) => a.trim());
  const name = checkName(nameArg, "npm run core:add <name> [admin|member]");
  if (roleArg !== undefined && !ROLES.includes(roleArg as Role)) throw new Error("Role must be admin or member.");
  const role: Role = (roleArg as Role | undefined) ?? "member";

  // Make sure the tables exist, and that the name is still free
  await migrate();
  if (await findUserByName(name)) {
    throw new Error(`"${name}" already exists. Use core:password, core:role or core:delete for existing users.`);
  }

  // Ask for the password (min 16 chars: a new user has no 2FA yet; typed twice, unique)
  const password = await askNewPassword();

  // Create the user row, then the account row holding the password hash
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser(
    { email: internalEmail(name), name, emailVerified: true, role },
    { method: "email-password" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: String(user.id),
    password: await ctx.password.hash(password),
  });

  console.log(`${name}: created as ${role} (id ${user.id}). Log in at /login, then turn on 2FA under Security.`);
});
