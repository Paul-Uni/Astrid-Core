import { defineConfig, devices } from "@playwright/test";

/**
 * Caddy route tests (tests/tracker-stub/README.md). Unlike tests/core, these
 * need the whole Docker setup running (Caddy + web + tracker-web), so they
 * start no server themselves. Default address: compose.local.yaml's.
 */
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.TRACKER_TEST_URL ?? "http://localhost:3000",
    ...devices["Desktop Chrome"],
    launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
  },
});
