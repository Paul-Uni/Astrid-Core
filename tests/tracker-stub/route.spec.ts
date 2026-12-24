import { expect, test, type Page } from "@playwright/test";
import { TEST_USERS } from "../core/users";

/**
 * The Caddy route to Tracker, checked from the outside. Needs the Docker
 * setup with the stub running and the two test users from tests/core/users.ts
 * (tests/tracker-stub/README.md). Without 2FA on those users.
 */
test.describe.configure({ mode: "serial" });
const { admin, member } = TEST_USERS;

async function signIn(page: Page, password: string) {
  await page.goto("/login");
  await page.getByPlaceholder("Enter Password").fill(password);
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page).toHaveURL(/\/core$/);
}

test("the gate route is closed from outside", async ({ request }) => {
  expect((await request.get("/core/gate/tracker", { maxRedirects: 0 })).status()).toBe(404);
});

test("signed out: the app path sends you to /login", async ({ request }) => {
  const res = await request.get("/core/tracker/app/", {
    maxRedirects: 0,
    headers: { "X-Core-User": admin.name, "X-Core-Secret": "guess" },
  });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toMatch(/\/login\?next=%2Fcore%2Ftracker%2Fapp%2F$/);
});

test("an app page opened while signed out comes back after the login, with its query", async ({ page }) => {
  await page.goto("/core/tracker/app/whoami?code=AbC-12_3&x=1");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByPlaceholder("Enter Password").fill(admin.password);
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page).toHaveURL(/\/core\/tracker\/app\/whoami\?code=AbC-12_3&x=1$/);
  await expect(page.locator("body")).toHaveText(new RegExp(`^\\d+ ${admin.name}$`));

  // Already signed in: straight there
  await page.goto("/login?next=%2Fcore%2Ftracker%2Fapp%2Fwhoami%3Fcode%3D2");
  await expect(page).toHaveURL(/\/core\/tracker\/app\/whoami\?code=2$/);

  // A made-up id or name doesn't reach the app
  const real = await page.locator("body").innerText();
  const forged = await page.request.get("/core/tracker/app/whoami", {
    headers: { "X-Core-User-Id": "999", "X-Core-User": "someone-else", "X-Forwarded-Uri": "/core/x" },
  });
  expect(await forged.text()).toBe(real);
});

test("the address core:delete uses can't be reached from a browser, even as admin", async ({ page }) => {
  await signIn(page, admin.password);
  for (const path of ["app/internal/users/1", "app/INTERNAL/users/1", "app/%69nternal/users/1", "app//internal/users/1", "app/x/../internal/users/1", "app/x/%2e%2e/internal/users/1", "app%2finternal/users/1", "app/internal%2fusers/1", "api/internal/users/1", "api/INTERNAL/users/1", "api//internal/users/1", "api/x/../internal/users/1", "api/x/%2e%2e/internal/users/1", "api%2finternal/users/1", "api/x/internal/users/1", "api/..%2finternal/users/1"]) {
    const res = await page.request.delete(`/core/tracker/${path}?name=x`, { maxRedirects: 0 });
    expect([404, 405], path).toContain(res.status());
  }
});

test("the desktop app's address needs no login, and nothing that would vouch for someone gets through", async ({ page, request }) => {
  await signIn(page, admin.password); // so the browser has the login cookie
  const headers = { "X-Core-User": "paul", "X-Core-User-Id": "1", "X-Core-Secret": "guess", Authorization: "Bearer token", "CF-Connecting-IP": "203.0.113.7" };
  for (const from of [page.request, request]) {
    const res = await from.get("/core/tracker/api/device", { headers, maxRedirects: 0 });
    expect(res.status()).toBe(200);
    const arrived = (await res.text()).toLowerCase();
    expect(arrived).toContain("/core/tracker/api/device\n");
    expect(arrived).toContain("authorization: bearer token");
    expect(arrived).toContain("cf-connecting-ip: 203.0.113.7");
    expect(arrived).not.toMatch(/^(cookie|x-core)/m);
  }
  // The answers for the apps are not open to the outside
  for (const path of ["/internal/app-access/tracker/1", "/Internal/app-access/tracker/1", "/%69nternal/app-access/tracker/1"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  }
});

test("member without access: 404 on the frame page and the app", async ({ page }) => {
  await signIn(page, member.password);
  expect((await page.goto("/core/tracker"))?.status()).toBe(404);
  expect((await page.request.get("/core/tracker/app/")).status()).toBe(404);
});

test("admin: Tracker runs in the frame over a WebSocket, a forged name is ignored", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  // Blazor's live connection: a real WebSocket (status 101) carries messages
  // both ways. Long polling would show up as repeated _blazor?id= requests instead.
  let wsMessages = 0;
  const polls: string[] = [];
  page.on("websocket", (ws) => {
    if (ws.url().includes("/core/tracker/app/_blazor")) ws.on("framereceived", () => wsMessages++);
  });
  page.on("request", (r) => {
    if (/_blazor\?id=/.test(r.url())) polls.push(r.url());
  });

  await signIn(page, admin.password);
  await page.setExtraHTTPHeaders({ "X-Core-User": "someone-else" });
  await page.goto("/core/tracker");
  const app = page.frameLocator('iframe[title="Tracker"]');
  await expect(app.locator("#user")).toHaveText(admin.name);

  // A click only counts once the live connection (SignalR) is up.
  await expect(async () => {
    await app.locator("#click").click();
    await expect(app.locator("#count")).not.toHaveText("0", { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  expect(wsMessages).toBeGreaterThan(0);
  expect(polls).toEqual([]);
  expect(violations).toEqual([]);
});

test("admin: a box instead of the frame while the app isn't available", async ({ page }) => {
  await signIn(page, admin.password);
  const box = page.getByText("Tracker is currently out of service");
  const frame = page.locator('iframe[title="Tracker"]');
  // 502 = container stopped, 503 = the app misses a part, 404 = no Caddy (npm run dev)
  for (const status of [502, 503, 404]) {
    await page.route("**/core/tracker/app/health", (r) => r.fulfill({ status }));
    await page.goto("/core/tracker");
    await expect(box).toBeVisible();
    await expect(frame).toHaveCount(0);
    await page.unroute("**/core/tracker/app/health");
  }
  // Back again: the frame appears without a reload.
  await expect(frame).toBeVisible({ timeout: 15_000 });
  await expect(box).toHaveCount(0);
});

test("admin: signing out closes the app's live connection", async ({ page }) => {
  await signIn(page, admin.password);
  const closed = new Promise<void>((resolve) =>
    page.on("websocket", (ws) => ws.on("close", () => resolve())),
  );
  await page.goto("/core/tracker");
  const app = page.frameLocator('iframe[title="Tracker"]');
  await expect(async () => {
    await app.locator("#click").click();
    await expect(app.locator("#count")).not.toHaveText("0", { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await closed;
  expect((await page.request.get("/core/tracker/app/", { maxRedirects: 0 })).status()).toBe(307);
});
