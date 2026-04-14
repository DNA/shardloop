import { test, expect } from "./fixtures";

test.describe("App shell", () => {
  test("page loads with correct title", async ({ freshPage: page }) => {
    await expect(page).toHaveTitle(/ShardLoop/);
  });

  test("shows header with logo and phase label", async ({ freshPage: page }) => {
    await expect(page.locator("h1")).toContainText("ShardLoop");
    await expect(page.locator("header")).toContainText("phase 1");
  });

  test("shows empty state on fresh load", async ({ freshPage: page }) => {
    const emptyState = page.getByTestId("empty-state");
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText("Your story awaits");
  });

  test("input textarea is visible and focusable", async ({ freshPage: page }) => {
    const textarea = page.getByTestId("input-textarea");
    await expect(textarea).toBeVisible();
    await textarea.focus();
    await expect(textarea).toBeFocused();
  });

  test("send button is visible but disabled when input is empty", async ({ freshPage: page }) => {
    const sendBtn = page.getByTestId("send-btn");
    await expect(sendBtn).toBeVisible();
    await expect(sendBtn).toBeDisabled();
  });

  test("send button enables when text is entered", async ({ freshPage: page }) => {
    const textarea = page.getByTestId("input-textarea");
    const sendBtn = page.getByTestId("send-btn");

    await textarea.fill("Hello dungeon");
    await expect(sendBtn).toBeEnabled();
  });

  test("settings button opens settings modal", async ({ freshPage: page }) => {
    const settingsBtn = page.getByTestId("settings-btn");
    await settingsBtn.click();

    const modal = page.getByTestId("settings-modal");
    await expect(modal).toBeVisible();
  });

  test("settings modal closes on backdrop click", async ({ freshPage: page }) => {
    await page.getByTestId("settings-btn").click();
    const modal = page.getByTestId("settings-modal");
    await expect(modal).toBeVisible();

    // Click the backdrop (outside the panel)
    await page.locator("[data-testid='settings-modal']").click({ position: { x: 10, y: 10 } });
    await expect(modal).not.toBeVisible();
  });
});
