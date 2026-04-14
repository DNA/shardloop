/**
 * Playwright test fixtures for ShardLoop E2E isolation.
 *
 * Provides a `freshPage` fixture that creates a new server-side session
 * before each test, then navigates to "/" where the app auto-loads the
 * newest session — guaranteeing a clean slate.
 */
import { test as base, type Page } from "@playwright/test";

export const test = base.extend<{ freshPage: Page }>({
  freshPage: async ({ page, baseURL }, use) => {
    // Create a fresh session via the API so this test starts clean
    await page.request.post(`${baseURL!.replace("5173", "3000")}/api/sessions`, {
      data: { name: `test-${Date.now()}` },
    });

    // Navigate — App.vue will auto-load the newest (just-created) session
    await page.goto("/");

    await use(page);
  },
});

export { expect } from "@playwright/test";
