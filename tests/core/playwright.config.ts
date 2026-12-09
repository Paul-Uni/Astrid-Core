import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Login-gate tests: npm run test:core (builds first).
 *
 * Starts the production build on port 3100 with its own throwaway database
 * (in the system temp folder) and test users, so it never touches data/core.db
 * or the dev server on :3000.
 *
 * To test a server that's already running instead (e.g. the Docker container),
 * set CORE_TEST_URL. That server needs the users from tests/core/users.ts.
 */
const PORT = 3100;
const external = process.env.CORE_TEST_URL;
const TEST_DB = join(tmpdir(), "astrid-core-test.db");
// The tests can run core: scripts against the same throwaway database.
if (!external) process.env.CORE_TEST_DB = TEST_DB;

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    // Optional: use an installed Chrome instead of Playwright's own browser.
    launchOptions: {
      executablePath: process.env.CHROME_PATH || undefined,
      // Headless Chromium has no GPU: render the WebGL stage with SwiftShader.
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  webServer: external
    ? undefined
    : {
        command: `node --import tsx tests/core/prepare.ts && next start -p ${PORT}`,
        cwd: "../..",
        url: `http://localhost:${PORT}/login`,
        reuseExistingServer: false,
        timeout: 60_000,
        env: {
          CORE_DB_PATH: TEST_DB,
          BETTER_AUTH_SECRET: "test-only-secret-not-used-anywhere-else-4f9c2a7e1b",
          BETTER_AUTH_URL: `http://localhost:${PORT}`,
        },
      },
});
