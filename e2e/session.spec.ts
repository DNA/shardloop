import { test, expect } from "@playwright/test";

test.describe("Session management", () => {
  test("new session button is visible", async ({ page }) => {
    await page.goto("/");
    const newBtn = page.getByTestId("new-session-btn");
    await expect(newBtn).toBeVisible();
  });

  test("clicking new session clears chat", async ({ page }) => {
    await page.goto("/");

    // Create a fresh session first
    await page.getByTestId("new-session-btn").click();
    // Wait for empty state to confirm clean slate
    await expect(page.getByTestId("empty-state")).toBeVisible();

    // Send a message
    const textarea = page.getByTestId("input-textarea");
    await textarea.fill("Hello world");
    await textarea.press("Enter");
    await expect(page.getByTestId("message-user").first()).toBeVisible();

    // Click new session again
    await page.getByTestId("new-session-btn").click();

    // Chat should be cleared
    const userMsgs = page.getByTestId("message-user");
    await expect(userMsgs).toHaveCount(0);
  });

  test("session selector is visible", async ({ page }) => {
    await page.goto("/");
    const selector = page.getByTestId("session-selector");
    await expect(selector).toBeVisible();
  });
});
