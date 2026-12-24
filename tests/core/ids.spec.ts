import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { expect, test } from "@playwright/test";

/**
 * User ids are permanent (scripts/lib.ts, keepIdsUnique), also on a database
 * from before that, and core:delete keeps the account while an app doesn't
 * confirm. Own throwaway database, needs no server.
 */
const dir = mkdtempSync(join(tmpdir(), "astrid-core-test-ids-"));
const file = join(dir, "core.db");
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

function script(name: string, args: string[], input = "", env: Record<string, string> = {}) {
  try {
    const out = execFileSync("node", ["--import", "tsx", `scripts/${name}.ts`, ...args], {
      env: { ...process.env, CORE_DB_PATH: file, BETTER_AUTH_SECRET: "test-only-secret-not-used-anywhere-else-4f9c2a7e1b", BETTER_AUTH_URL: "http://localhost:3100", ...env },
      input,
      stdio: "pipe",
    });
    return { ok: true, text: out.toString() };
  } catch (err) {
    const e = err as { stdout: Buffer; stderr: Buffer };
    return { ok: false, text: `${e.stdout}${e.stderr}` };
  }
}
const query = <T>(run: (db: Database.Database) => T) => {
  const db = new Database(file);
  try {
    return run(db);
  } finally {
    db.close();
  }
};
const idOf = (name: string) => query((db) => (db.prepare(`SELECT id FROM "user" WHERE name = ?`).get(name) as { id: number }).id);

test("an old database is converted without losing anything, and ids never come back", () => {
  script("core-add", ["one", "admin"], "\n");
  script("core-add", ["two"], "\n");

  // Back to how Better Auth creates the table, with a session, 2FA and a log
  // entry of a user (7) who was deleted long ago
  query((db) => {
    db.pragma("foreign_keys = OFF");
    const { sql } = db.prepare(`SELECT sql FROM sqlite_master WHERE name = 'user'`).get() as { sql: string };
    db.exec(sql.replace(/ autoincrement/i, "").replace(/^CREATE TABLE "user"/, 'CREATE TABLE "plain"'));
    db.exec(`INSERT INTO "plain" SELECT * FROM "user"; DROP TABLE "user"; ALTER TABLE "plain" RENAME TO "user"`);
    db.exec(`INSERT INTO session (expiresAt, token, createdAt, updatedAt, userId) VALUES (1, 't', 1, 1, 2)`);
    db.exec(`INSERT INTO "twoFactor" (secret, backupCodes, userId) VALUES ('s', 'b', 1)`);
    db.exec(`CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, event TEXT, user_id INTEGER, ip TEXT, user_agent TEXT, detail TEXT)`);
    db.exec(`INSERT INTO audit_log (at, event, user_id) VALUES (1, 'login', 7)`);
    expect((db.prepare(`SELECT sql FROM sqlite_master WHERE name = 'user'`).get() as { sql: string }).sql).not.toMatch(/autoincrement/i);
  });
  const snapshot = () =>
    query((db) => ["user", "account", "session", "twoFactor", "audit_log"].map((t) => db.prepare(`SELECT * FROM "${t}"`).all()));
  const before = snapshot();

  expect(script("core-setup", []).text).toContain("user ids are now permanent");
  expect(snapshot()).toEqual(before);
  expect(script("core-setup", []).text).toContain("up to date");
  query((db) => {
    expect(db.pragma("foreign_key_check")).toEqual([]);
    expect(db.pragma("integrity_check")).toEqual([{ integrity_check: "ok" }]);
    // Names stay unique, ignoring case
    expect(() => db.exec(`INSERT INTO "user" (name, email, emailVerified, createdAt, updatedAt) VALUES ('ONE', 'x', 1, 1, 1)`)).toThrow(/UNIQUE/);
  });

  script("core-add", ["three"], "\n");
  expect(idOf("three")).toBe(8);
  query((db) => {
    db.pragma("foreign_keys = ON");
    db.exec(`DELETE FROM "user" WHERE id = 8`);
  });
  script("core-add", ["four"], "\n");
  expect(idOf("four")).toBe(9);
});

test("core:delete keeps the account while an app doesn't answer", () => {
  // Outside Docker nobody answers to the name tracker-api
  const res = script("core-delete", ["four"], "four\n", { CORE_APP_SECRET: "test" });
  expect(res.ok).toBe(false);
  expect(res.text).toContain("Tracker didn't confirm");
  expect(res.text).toContain("NOT deleted");
  expect(idOf("four")).toBe(9);
  expect(query((db) => db.prepare(`SELECT count(*) AS n FROM account WHERE userId = 9`).get())).toEqual({ n: 1 });

  expect(script("core-delete", ["four"], "four\n", { CORE_APP_SECRET: "" }).text).toContain("CORE_APP_SECRET is not set");
  expect(idOf("four")).toBe(9);
});
