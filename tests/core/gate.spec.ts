import { spawnSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { totp } from "./totp";
import { TEST_USERS } from "./users";

/**
 * The login gate, tested like an attacker and like a user would use it.
 * The tests run in order and share state (2FA gets turned on halfway), so
 * they're serial. Explained in docs/CORE.md ("Phase 2: tests").
 */
test.describe.configure({ mode: "serial" });

const { admin, member } = TEST_USERS;
let secret = "";
let backupCode = "";
let secondBackupCode = "";

/** Run a core: script against the test database, like on the command line. */
function script(name: string, args: string[], input: string) {
  const res = spawnSync("node", ["--import", "tsx", `scripts/${name}.ts`, ...args], {
    env: { ...process.env, CORE_DB_PATH: process.env.CORE_TEST_DB },
    input,
    encoding: "utf8",
  });
  return { ok: res.status === 0, text: res.stdout + res.stderr };
}

async function enterPassword(page: Page, password: string) {
  await page.goto("/login");
  await page.getByPlaceholder("Enter Password").fill(password);
  await page.getByRole("button", { name: "Enter" }).click();
}

async function enterCode(page: Page, code: string, trust = false) {
  await page.getByPlaceholder("Enter Code").fill(code);
  await page.locator("input[name=trust]").setChecked(trust, { force: true });
  await page.getByRole("button", { name: "Enter" }).click();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

const errorText = (page: Page) => page.locator("#login-error");

test("security headers are sent on public and private pages", async ({ request }) => {
  for (const path of ["/", "/login"]) {
    const res = await request.get(path);
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-powered-by"]).toBeUndefined();
  }
  // A new nonce for every request.
  const a = (await request.get("/login")).headers()["content-security-policy"];
  const b = (await request.get("/login")).headers()["content-security-policy"];
  expect(a).not.toBe(b);
});

test("the public page runs under the CSP without violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy|Refused to/i.test(msg.text())) violations.push(msg.text());
  });
  await page.goto("/");
  // The 3D stage only reports ready if the page's scripts ran.
  await expect(page.locator("[data-stage=ready]")).toBeAttached({ timeout: 30_000 });
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  expect(violations).toEqual([]);
});

test("logged out: every /core page sends you to /login", async ({ page }) => {
  await page.goto("/core");
  await expect(page).toHaveURL(/\/login$/);
  // Any other page is remembered for after the login.
  for (const path of ["/core/security", "/core/system", "/core/does-not-exist", "/core/security?page=2"]) {
    await page.goto(path);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
  }
});

test("a made-up session cookie doesn't get in", async ({ request }) => {
  // Both cookie names: without and with the __Secure- prefix used on https.
  for (const name of ["core.session_token", "__Secure-core.session_token"]) {
    const res = await request.get("/core", { headers: { cookie: `${name}=forged.token` }, maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/login$/);
  }
});

test("a wrong password is denied without detail", async ({ page }) => {
  await enterPassword(page, "definitely-not-a-real-password");
  await expect(errorText(page)).toHaveText("Access denied.");
  await expect(page).toHaveURL(/\/login$/);
});

test("member: signs in, but admin pages answer 404", async ({ page }) => {
  await enterPassword(page, member.password);
  await expect(page).toHaveURL(/\/core$/);
  await expect(page.getByRole("heading", { name: `Welcome back, ${member.name}.` })).toBeVisible();

  const res = await page.goto("/core/system");
  expect(res?.status()).toBe(404);

  // Members don't see the login activity at all (admins only).
  await page.goto("/core/security");
  await expect(page.getByRole("heading", { name: "Security" })).toBeVisible();
  await expect(page.getByText("Login activity")).toHaveCount(0);
  await expect(page.locator("tr[data-event]")).toHaveCount(0);
  await signOut(page);
  await page.goto("/core");
  await expect(page).toHaveURL(/\/login$/);
});

test("member: lands on the page they wanted, before and after signing in", async ({ page }) => {
  await page.goto("/core/security?page=2");
  await page.getByPlaceholder("Enter Password").fill(member.password);
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page).toHaveURL(/\/core\/security\?page=2$/);
  await expect(page.getByRole("heading", { name: "Security" })).toBeVisible();

  // Already signed in: straight there. Another site or a closed path: /core.
  await page.goto("/login?next=%2Fcore%2Fsecurity");
  await expect(page).toHaveURL(/\/core\/security$/);
  for (const bad of ["https://evil.example/", "//evil.example/core/", "/core/gate/tracker", "/core/tracker/api/items"]) {
    await page.goto(`/login?next=${encodeURIComponent(bad)}`);
    await expect(page).toHaveURL(/:\d+\/core$/);
  }
  await signOut(page);
});

test("a target changed in the form itself doesn't leave the site", async ({ page }) => {
  await page.goto("/login?next=%2Fcore%2Fsecurity");
  await page.locator("input[name=next]").evaluate((el: HTMLInputElement) => (el.value = "//evil.example/core/"));
  await page.getByPlaceholder("Enter Password").fill(member.password);
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page).toHaveURL(/:\d+\/core$/);
  await signOut(page);
});

test("admin: turns on 2FA", async ({ page }) => {
  await enterPassword(page, admin.password);
  await expect(page).toHaveURL(/\/core$/);
  await page.goto("/core/security");
  await page.getByPlaceholder("Password").fill(admin.password);
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByText("Can't scan? Show the setup key").click();
  const uri = await page.locator("details p").innerText();
  secret = new URL(uri).searchParams.get("secret")!;
  expect(secret).toMatch(/^[A-Z2-7]+=*$/);
  backupCode = (await page.getByText(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/).first().innerText()).trim();
  secondBackupCode = (await page.getByText(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/).nth(1).innerText()).trim();

  await page.getByLabel("Code from the app").fill(totp(secret));
  await page.getByRole("button", { name: "Turn on 2FA" }).click();
  await expect(page.getByText("On. Logging in asks for a code")).toBeVisible();
  await signOut(page);
});

test("admin: password alone isn't enough any more, a wrong code is denied", async ({ page }) => {
  await enterPassword(page, admin.password);
  await expect(page.getByPlaceholder("Enter Code")).toBeVisible();
  // The half-logged-in state (password ok, code pending) must not open /core.
  const peek = await page.context().newPage();
  await peek.goto("/core");
  await expect(peek).toHaveURL(/\/login$/);
  await peek.close();

  await enterCode(page, "000000");
  await expect(errorText(page)).toHaveText("Access denied.");
});

test("admin: the right code gets in, and the log shows what happened", async ({ page }) => {
  test.setTimeout(60_000);
  await enterPassword(page, admin.password);
  // Wait for a fresh 30-second window, so this isn't the code used to turn 2FA on.
  const step = Math.floor(Date.now() / 30000);
  while (Math.floor(Date.now() / 30000) === step) await page.waitForTimeout(500);
  await enterCode(page, totp(secret));
  await expect(page).toHaveURL(/\/core$/);

  await page.goto("/core/security");
  await expect(page.getByText("Login activity")).toBeVisible();
  for (const event of ["password_fail", "code_fail", "password_ok", "2fa_on", "logout"]) {
    await expect(page.locator(`tr[data-event="${event}"]`).first()).toBeVisible();
  }
  await expect(page.locator('tr[data-event="login"]').first()).toContainText("totp");
  await signOut(page);
});

test("admin: a backup code works exactly once, and 2FA keeps the wanted page", async ({ page }) => {
  await page.goto("/core/system");
  await page.getByPlaceholder("Enter Password").fill(admin.password);
  await page.getByRole("button", { name: "Enter" }).click();
  await enterCode(page, backupCode);
  await expect(page).toHaveURL(/\/core\/system$/);
  await signOut(page);

  await enterPassword(page, admin.password);
  await enterCode(page, backupCode);
  await expect(errorText(page)).toHaveText("Access denied.");
});

test("a password with 8 characters needs 2FA", async ({ page }) => {
  test.skip(!process.env.CORE_TEST_DB, "needs the test database (not available with CORE_TEST_URL)");
  const twice = (pw: string) => `${pw}\n${pw}\n`;
  // Without 2FA: still 16
  expect(script("core-password", [member.name], twice("short-08")).text).toContain("too short (min 16)");
  expect(script("core-password", [member.name], twice("fifteen-chars-0")).text).toContain("too short (min 16)");
  // With 2FA: 8, but not 7, and never someone else's
  expect(script("core-password", [admin.name], twice("short-7")).text).toContain("too short (min 8)");
  expect(script("core-password", [admin.name], twice(member.password)).text).toContain("Another user already has this password");
  expect(script("core-password", [admin.name], twice("short-08")).ok).toBe(true);

  await enterPassword(page, "short-08");
  await expect(page.getByPlaceholder("Enter Code")).toBeVisible();
  await enterCode(page, secondBackupCode);
  await expect(page).toHaveURL(/\/core$/);
  await signOut(page);
});

test("admin: core:reset-2fa turns 2FA off and needs a long password again", async ({ page }) => {
  test.skip(!process.env.CORE_TEST_DB, "needs the test database (not available with CORE_TEST_URL)");
  // A short password is refused, and 2FA stays on
  const refused = script("core-reset-2fa", [admin.name], `${admin.name}\nshort-08\nshort-08\n`);
  expect(refused.ok).toBe(false);
  expect(refused.text).toContain("too short (min 16)");
  await enterPassword(page, "short-08");
  await expect(page.getByPlaceholder("Enter Code")).toBeVisible();

  expect(script("core-reset-2fa", [admin.name], `${admin.name}\n${admin.password}\n${admin.password}\n`).ok).toBe(true);
  await enterPassword(page, "short-08");
  await expect(errorText(page)).toHaveText("Access denied.");
  await enterPassword(page, admin.password);
  await expect(page).toHaveURL(/\/core$/);
  await page.goto("/core/security");
  await expect(page.getByText("Off. Confirm your password to set it up.")).toBeVisible();
  await expect(page.locator('tr[data-event="2fa_reset"]').first()).toBeVisible();
  await signOut(page);
});

test("too many wrong attempts lock the login, even for the right password", async ({ page }) => {
  // Last on purpose: afterwards this IP is locked out for 15 minutes.
  // The wrong backup code above already counts as one failure.
  let locked = false;
  for (let i = 0; i < 6 && !locked; i++) {
    await enterPassword(page, `wrong-password-${i}`);
    await expect(errorText(page)).toBeVisible();
    locked = (await errorText(page).innerText()).startsWith("Too many attempts");
  }
  expect(locked).toBe(true);
  await enterPassword(page, admin.password);
  await expect(errorText(page)).toContainText("Too many attempts");
  await expect(page).toHaveURL(/\/login$/);
});
