import { defineConfig } from "@playwright/test";

/**
 * Browser checks for the demo (e2e/*.e2e.ts). `pnpm e2e` starts the dev server on port 5199 for
 * the run (or reuses one already there); `pnpm e2e:live` runs the same checks on the published site.
 * Every test starts the browser clock at 16:00 today (e2e/app.ts), so results don't depend on when
 * the suite is run.
 */
const live = process.env.E2E_BASE_URL;
const local = "http://localhost:5199/yoga-dashboard-demo/";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 120_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [["list"]],
  use: {
    baseURL: live ?? local,
    viewport: { width: 1440, height: 1000 },
    actionTimeout: 6_000,
    trace: "retain-on-failure",
  },
  webServer: live ? undefined : {
    command: "pnpm exec vite --config vite.config.ts --port 5199 --strictPort",
    url: local,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
