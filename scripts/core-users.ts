/**
 * npm run core:users
 *
 * Lists all users with id, role and whether 2FA is on. Never shows passwords:
 * only their one-way hashes are stored, which can't be turned back into text.
 */
import { auth } from "../src/core/server/auth";
import { migrate, run } from "./lib";

run(async () => {
  // Make sure the tables exist, then load every user
  await migrate();
  const ctx = await auth.$context;
  const users = await ctx.internalAdapter.listUsers();

  // Empty database: say how to add the first user
  if (!users.length) {
    console.log("No users yet. Add one with:  npm run core:add <name> [admin|member]");
    return;
  }

  // One row per user: id, name, role, 2FA on/off
  console.table(
    users.map((u) => {
      const x = u as typeof u & { role?: string | null; twoFactorEnabled?: boolean | null };
      return { id: Number(x.id), name: x.name, role: x.role ?? "member", "2fa": x.twoFactorEnabled ? "on" : "off" };
    }),
  );
});
