import { spawnSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import Database from "better-sqlite3";
import { expect, test, type Page } from "@playwright/test";
import { totp } from "./totp";
import { TEST_USERS } from "./users";

/**
 * The Accounts page, locking, and the internal address for connected apps
 * (docs/CORE.md, section 7). Own users, so gate.spec.ts finds its two as it
 * left them. A small stand-in plays Caddy's internal door with Tracker behind it.
 */
test.describe.configure({ mode: "serial", timeout: 60_000 });
test.skip(!process.env.CORE_TEST_DB, "needs the test database (not available with CORE_TEST_URL)");

const boss = { name: "boss", password: "test-boss-password-0003" };
const kitty = { name: "kitty", password: "test-kitty-password-0004" };
const SECRET = "test-app-secret"; // playwright.config.ts gives the server the same
let secret = ""; // boss's authenticator

function script(name: string, args: string[], input = "") {
  const res = spawnSync("node", ["--import", "tsx", `scripts/${name}.ts`, ...args], {
    env: { ...process.env, CORE_DB_PATH: process.env.CORE_TEST_DB },
    input,
    encoding: "utf8",
  });
  return { ok: res.status === 0, text: res.stdout + res.stderr };
}
function idOf(name: string) {
  const db = new Database(process.env.CORE_TEST_DB!, { readonly: true });
  try {
    return Number((db.prepare(`SELECT id FROM "user" WHERE name = ?`).get(name) as { id: number } | undefined)?.id ?? 0);
  } finally {
    db.close();
  }
}

// Tracker's side of a deletion
let tracker: Server;
let trackerAnswers = 204;
const asked: string[] = [];
test.beforeAll(async () => {
  tracker = createServer((req, res) => {
    asked.push(`${req.method} ${req.url} ${req.headers["x-core-secret"] === SECRET} ${"x-core-user" in req.headers}`);
    res.writeHead(trackerAnswers).end();
  });
  await new Promise<void>((done) => tracker.listen(Number(process.env.CORE_TEST_APPS_PORT), "127.0.0.1", done));
});
test.afterAll(() => void tracker.close());

async function enterPassword(page: Page, password: string) {
  await page.goto("/login");
  await page.getByPlaceholder("Enter Password").fill(password);
  await page.getByRole("button", { name: "Enter" }).click();
}
async function signInBoss(page: Page) {
  await enterPassword(page, boss.password);
  await page.getByPlaceholder("Enter Code").fill(totp(secret));
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page).toHaveURL(/\/core$/);
  await page.goto("/core/admin");
}
async function open(page: Page, name: string, item: string) {
  await page.getByRole("button", { name: `Manage ${name}` }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
  return page.getByRole("dialog");
}
const row = (page: Page, name: string) => page.locator(`tr[data-account="${name}"]`);
const access = (page: Page, id: number, headers: Record<string, string> = { "X-Core-Secret": SECRET }, app = "tracker") =>
  page.request.get(`/internal/app-access/${app}/${id}`, { headers });

test("members get a 404 on the page, and nobody can change anything without 2FA", async ({ page, browser }) => {
  expect(script("core-add", [boss.name, "admin"], `${boss.password}\n${boss.password}\n`).ok).toBe(true);
  expect(script("core-add", [kitty.name], `${kitty.password}\n${kitty.password}\n`).ok).toBe(true);

  await enterPassword(page, kitty.password);
  await expect(page).toHaveURL(/\/core$/);
  await expect(page.getByRole("button", { name: "Admin" })).toHaveCount(0);
  expect((await page.goto("/core/admin"))?.status()).toBe(404);

  const other = await (await browser.newContext()).newPage();
  await enterPassword(other, boss.password);
  await expect(other).toHaveURL(/\/core$/);
  await other.goto("/core/admin");
  await expect(row(other, kitty.name)).toBeVisible();
  await expect(other.getByText("Turn on 2FA under Security")).toBeVisible();
  await expect(other.getByRole("button", { name: /Manage|Add account/ })).toHaveCount(0);

  // Turn it on for the rest of the tests
  await other.goto("/core/security");
  await other.getByPlaceholder("Password").fill(boss.password);
  await other.getByRole("button", { name: "Continue" }).click();
  await other.getByText("Can't scan? Show the setup key").click();
  secret = new URL(await other.locator("details p").innerText()).searchParams.get("secret")!;
  await other.getByLabel("Code from the app").fill(totp(secret));
  await other.getByRole("button", { name: "Turn on 2FA" }).click();
  await expect(other.getByText("On. Logging in asks for a code")).toBeVisible();
  await other.context().close();
});

test("a member who sends the admin's request themselves changes nothing", async ({ page, browser }) => {
  // Record what the browser sends for a real change
  await signInBoss(page);
  const dialog = await open(page, kitty.name, "Make admin");
  await dialog.getByLabel("Your 2FA code").fill("000000");
  const sent = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/core/admin"));
  await dialog.getByRole("button", { name: "Change role" }).click();
  const request = await sent;
  await expect(dialog.getByRole("alert")).toContainText("didn't match");

  // The same from a member's session, with a code that would be right for the admin
  const member = await (await browser.newContext()).newPage();
  await enterPassword(member, kitty.password);
  await expect(member).toHaveURL(/\/core$/);
  const { "next-action": action, "content-type": type, "next-router-state-tree": tree } = await request.allHeaders();
  const replay = async (from: Page) => {
    const res = await from.request.post("/core/admin", {
      headers: { "next-action": action!, "content-type": type!, "next-router-state-tree": tree!, origin: new URL(page.url()).origin },
      data: Buffer.from(request.postDataBuffer()!.toString("latin1").replace("000000", totp(secret)), "latin1"),
    });
    return res.text();
  };
  expect(await replay(member)).not.toContain("is now admin");
  await member.context().close();
  await page.reload();
  await expect(row(page, kitty.name)).toContainText("member");

  // The same request does work from the admin's session, so it was the role that stopped it
  expect(await replay(page)).toContain("is now admin");
  expect(script("core-role", [kitty.name, "member"]).ok).toBe(true);
});

test("add with a generated password, shown once and not in the log", async ({ page }) => {
  await signInBoss(page);
  await page.getByRole("button", { name: "Add account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("nova");
  await dialog.getByLabel("Your 2FA code").fill("12");
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog.getByRole("alert")).toContainText("6-digit code");
  await expect(dialog.getByLabel("Name")).toHaveValue("nova"); // kept after a mistake
  await dialog.getByLabel("Your 2FA code").fill(totp(secret));
  await dialog.getByRole("button", { name: "Add account" }).click();
  const password = await dialog.locator("[data-password]").innerText();
  expect(password).toMatch(/^[\w-]{24}$/);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(row(page, "nova")).toContainText("member");
  await expect(page.getByText(password)).toHaveCount(0);

  await page.goto("/core/security");
  const line = page.locator('tr[data-event="account_add"]').first();
  await expect(line).toContainText("nova");
  await expect(line).toContainText(`by ${boss.name}`);
  expect(await page.content()).not.toContain(password);

  await page.context().clearCookies();
  await enterPassword(page, password);
  await expect(page).toHaveURL(/\/core$/);
});

test("a lock ends open sessions, half-finished logins and app access", async ({ page, browser }) => {
  const id = idOf(kitty.name);
  script("core-role", [kitty.name, "admin"]); // Tracker is admin-only
  const user = await (await browser.newContext()).newPage();
  await enterPassword(user, kitty.password);
  await expect(user).toHaveURL(/\/core$/);
  const before = await (await access(page, id)).json();
  expect(before).toMatchObject({ id, name: kitty.name });

  await signInBoss(page);
  const dialog = await open(page, kitty.name, "Lock");
  await dialog.getByLabel("Your 2FA code").fill(totp(secret));
  await dialog.getByRole("button", { name: "Lock account" }).click();
  await expect(dialog.getByRole("status")).toContainText("locked");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(row(page, kitty.name)).toContainText("locked");

  await user.goto("/core");
  await expect(user).toHaveURL(/\/login$/);
  await enterPassword(user, kitty.password);
  await expect(user.locator("#login-error")).toHaveText("Access denied.");
  const refused = await access(page, id);
  expect([refused.status(), refused.headers()["x-core-access"]]).toEqual([404, "refused"]);

  // Unlocked: the login works, app logins from before the lock stay invalid
  expect(script("core-unlock", [kitty.name]).ok).toBe(true);
  await enterPassword(user, kitty.password);
  await expect(user).toHaveURL(/\/core$/);
  const after = await (await access(page, id)).json();
  expect(Date.parse(after.devicesValidFrom)).toBeGreaterThan(Date.parse(before.devicesValidFrom));
  await user.context().close();

  // Boss is halfway through (password right, code to come) when the terminal locks them
  const half = await (await browser.newContext()).newPage();
  await enterPassword(half, boss.password);
  await expect(half.getByPlaceholder("Enter Code")).toBeVisible();
  expect(script("core-lock", [boss.name]).ok).toBe(true);
  await half.getByPlaceholder("Enter Code").fill(totp(secret));
  await half.getByRole("button", { name: "Enter" }).click();
  await expect(half.locator("#login-error")).toHaveText("Access denied.");
  await half.goto("/core");
  await expect(half).toHaveURL(/\/login$/);
  await half.context().close();
  expect(script("core-unlock", [boss.name]).ok).toBe(true);
});

test("only the right secret gets an answer about an account", async ({ page }) => {
  const id = idOf(boss.name);
  const yes = await access(page, id);
  expect(yes.status()).toBe(200);
  expect((await yes.json()).devicesValidFrom).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
  // Only a real "no" is marked, because the app signs its user out then
  const mark = "x-core-access";
  expect(yes.headers()[mark]).toBeUndefined();
  for (const [wrong, status] of [
    [await access(page, id, {}), 403],
    [await access(page, id, { "X-Core-Secret": "someone-elses" }), 403],
    [await access(page, id, { "X-Core-Secret": SECRET }, "unknown"), 403],
    [await access(page, id, { "X-Core-Secret": SECRET }, "__proto__"), 403],
    [await page.request.get("/internal/app-access/tracker/abc", { headers: { "X-Core-Secret": SECRET } }), 400],
  ] as const) {
    expect(wrong.status()).toBe(status);
    expect(wrong.headers()[mark]).toBeUndefined();
  }
  for (const no of [9999, idOf("nova")]) { // nobody, and a member without access to Tracker
    const res = await access(page, no);
    expect([res.status(), res.headers()[mark]]).toEqual([404, "refused"]);
  }
});

test("delete needs the name and the app's yes", async ({ page }) => {
  const id = idOf("nova");
  await signInBoss(page);
  const dialog = await open(page, "nova", "Delete");
  const submit = async (name: string) => {
    await dialog.getByLabel("Type nova to confirm").fill(name);
    await dialog.getByLabel("Your 2FA code").fill(totp(secret));
    await dialog.getByRole("button", { name: "Delete for good" }).click();
  };
  await submit("nov");
  await expect(dialog.getByRole("alert")).toContainText("Type nova");
  expect(asked).toEqual([]);

  trackerAnswers = 500;
  await submit("nova");
  await expect(dialog.getByRole("alert")).toContainText("NOT deleted");
  expect(idOf("nova")).toBe(id);

  trackerAnswers = 204;
  await submit("nova");
  await expect(dialog.getByRole("status")).toContainText("nova was deleted, with all data in Tracker");
  expect(asked.at(-1)).toBe(`DELETE /app-data/tracker/${id}?name=nova true false`);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(row(page, "nova")).toHaveCount(0);
});

test("your own account: no lock, role or delete; a new password signs you out", async ({ page }) => {
  await signInBoss(page);
  await page.getByRole("button", { name: `Manage ${boss.name}` }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["New password", "Reset 2FA"]);
  await page.keyboard.press("Escape");

  // Also not when the form is changed by hand
  let dialog = await open(page, kitty.name, "Lock");
  await dialog.locator("input[name=id]").evaluate((el: HTMLInputElement, id) => (el.value = String(id)), idOf(boss.name));
  await dialog.getByLabel("Your 2FA code").fill(totp(secret));
  await dialog.getByRole("button", { name: "Lock account" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Not on your own account");
  await page.keyboard.press("Escape");

  dialog = await open(page, boss.name, "New password");
  await dialog.getByLabel("New password").fill("short-09");
  await dialog.getByLabel("Your 2FA code").fill(totp(secret));
  await dialog.getByRole("button", { name: "Set password" }).click();
  await expect(page).toHaveURL(/\/login$/);
  boss.password = "short-09";
});

test("wrong codes run out after five", async ({ page }) => {
  await signInBoss(page);
  const dialog = await open(page, kitty.name, "Lock");
  const tryCode = async (code: string) => {
    await dialog.getByLabel("Your 2FA code").fill(code);
    const answered = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/core/admin"));
    await dialog.getByRole("button", { name: "Lock account" }).click();
    await answered;
  };
  for (let i = 0; i < 5; i++) await tryCode("000000");
  await tryCode(totp(secret));
  await expect(dialog.getByRole("alert")).toContainText("Too many wrong codes");
  await page.reload();
  await expect(row(page, kitty.name)).toContainText("active");
});

test("the last admin who can sign in can't be locked, demoted or deleted", () => {
  const all = [boss.name, kitty.name, TEST_USERS.admin.name];
  expect(script("core-role", [kitty.name, "member"]).ok).toBe(true);
  expect(script("core-lock", [TEST_USERS.admin.name]).ok).toBe(true);
  for (const res of [
    script("core-lock", [boss.name]),
    script("core-role", [boss.name, "member"]),
    script("core-delete", [boss.name], `${boss.name}\n`),
  ]) {
    expect(res.ok).toBe(false);
    expect(res.text).toContain("last admin who can sign in");
  }
  expect(script("core-unlock", [TEST_USERS.admin.name]).ok).toBe(true);
  expect(all.every((name) => idOf(name) > 0)).toBe(true);
});
