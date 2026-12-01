import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests for the storefront checkout. They need a database with the demo catalogue
 * (`npm run db:seed:demo`) and place real orders in it, which the teardown deletes again.
 *
 *   npm run build && npm run test:e2e      starts `next start` on port 3100 for the run
 *   E2E_BASE_URL=http://localhost:3000 npm run test:e2e      uses a server that is already running
 *   E2E_BROWSER_CHANNEL=chrome npm run test:e2e              uses the installed Chrome instead of
 *                                                            `npx playwright install chromium`
 */
const port = Number(process.env.E2E_PORT || 3100);
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalTeardown: "./tests/e2e/teardown.ts",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.E2E_BROWSER_CHANNEL || undefined } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: process.env.E2E_BROWSER_CHANNEL || undefined } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
