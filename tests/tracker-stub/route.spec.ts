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
  expect(res.headers().location).toMatch(/\/login$/);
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
