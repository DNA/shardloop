import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Each test run gets its own temp data directory so tests never
// touch ~/.shardloop or leak state between runs.
const testDataDir = join(tmpdir(), `shardloop-e2e-${process.pid}`);

export default defineConfig({
  testDir: "./e2e",
  // Serial within each file — tests share one server, so parallel
  // tests would race on "newest session" selection.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",

  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
    headless: true,
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],

  webServer: [
    {
      command: `bun shardloop.ts --data-dir ${testDataDir}`,
      port: 3000,
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
    {
      command: "bunx vite dev",
      port: 5173,
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
  ],
});
