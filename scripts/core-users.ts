/**
 * npm run core:users
 *
 * Lists all users with their role and whether 2FA is on. Never shows passwords
 * (they're only stored as hashes anyway).
 */
import { auth } from "../src/backend/server/auth";
import { migrate, run } from "./lib";

run(async () => {
  await migrate();
  const ctx = await auth.$context;
  const users = await ctx.internalAdapter.listUsers();
  if (!users.length) {
    console.log("No users yet. Add one with:  npm run core:add-user <name> [admin|member]");
    return;
  }
  console.table(
    users.map((u) => {
      const x = u as typeof u & { role?: string | null; twoFactorEnabled?: boolean | null };
      return { name: x.name, role: x.role ?? "member", "2fa": x.twoFactorEnabled ? "on" : "off" };
    }),
  );
});
