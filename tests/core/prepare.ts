/**
 * Fresh test database for the login-gate tests (tests/core/gate.spec.ts).
 * Runs before the test server starts: deletes the old test DB, creates the
 * tables and two users. Never touches data/core.db (CORE_DB_PATH points elsewhere).
 */
import { rmSync } from "node:fs";
import { TEST_USERS } from "./users";

const dbPath = process.env.CORE_DB_PATH;
if (!dbPath || !dbPath.includes("astrid-core-test"))
  throw new Error("CORE_DB_PATH must point at the test database.");
for (const suffix of ["", "-wal", "-shm"])
  rmSync(dbPath + suffix, { force: true });

async function main() {
  const { auth } = await import("../../src/core/server/auth");
  const { internalEmail } = await import("../../src/core/server/users");
  const { migrate } = await import("../../scripts/lib");

  await migrate();
  const ctx = await auth.$context;
  for (const u of Object.values(TEST_USERS)) {
    const user = await ctx.internalAdapter.createUser(
      {
        email: internalEmail(u.name),
        name: u.name,
        emailVerified: true,
        role: u.role,
      },
      { method: "email-password" },
    );
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password: await ctx.password.hash(u.password),
    });
  }
  console.log("Test database ready:", dbPath);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
