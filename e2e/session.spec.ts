import { test, expect } from "./fixtures";

test.describe("Session management", () => {
  test("new session button is visible", async ({ freshPage: page }) => {
    const newBtn = page.getByTestId("new-session-btn");
    await expect(newBtn).toBeVisible();
  });

  test("clicking new session clears chat", async ({ freshPage: page }) => {
    // freshPage already gives us a clean session with empty state
    await expect(page.getByTestId("empty-state")).toBeVisible();

    // Send a message
    const textarea = page.getByTestId("input-textarea");
    await textarea.fill("Hello world");
    await textarea.press("Enter");
    await expect(page.getByTestId("message-user").first()).toBeVisible();

    // Click new session
    await page.getByTestId("new-session-btn").click();

    // Chat should be cleared
    const userMsgs = page.getByTestId("message-user");
    await expect(userMsgs).toHaveCount(0);
  });

  test("session selector is visible", async ({ freshPage: page }) => {
    const selector = page.getByTestId("session-selector");
    await expect(selector).toBeVisible();
  });
});
