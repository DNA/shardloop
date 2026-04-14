import { test, expect } from "@playwright/test";

test.describe("App shell", () => {
  test("page loads with correct title", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/ShardLoop/);
  });

  test("shows header with logo and phase label", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("ShardLoop");
    await expect(page.locator("header")).toContainText("phase 1");
  });

  test("shows empty state on fresh load", async ({ page }) => {
    await page.goto("/");
    const emptyState = page.getByTestId("empty-state");
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText("Your story awaits");
  });

  test("input textarea is visible and focusable", async ({ page }) => {
    await page.goto("/");
    const textarea = page.getByTestId("input-textarea");
    await expect(textarea).toBeVisible();
    await textarea.focus();
    await expect(textarea).toBeFocused();
  });

  test("send button is visible but disabled when input is empty", async ({ page }) => {
    await page.goto("/");
    const sendBtn = page.getByTestId("send-btn");
    await expect(sendBtn).toBeVisible();
    await expect(sendBtn).toBeDisabled();
  });

  test("send button enables when text is entered", async ({ page }) => {
    await page.goto("/");
    const textarea = page.getByTestId("input-textarea");
    const sendBtn = page.getByTestId("send-btn");

    await textarea.fill("Hello dungeon");
    await expect(sendBtn).toBeEnabled();
  });

  test("settings button opens settings modal", async ({ page }) => {
    await page.goto("/");
    const settingsBtn = page.getByTestId("settings-btn");
    await settingsBtn.click();

    const modal = page.getByTestId("settings-modal");
    await expect(modal).toBeVisible();
  });

  test("settings modal closes on backdrop click", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("settings-btn").click();
    const modal = page.getByTestId("settings-modal");
    await expect(modal).toBeVisible();

    // Click the backdrop (outside the panel)
    await page.locator("[data-testid='settings-modal']").click({ position: { x: 10, y: 10 } });
    await expect(modal).not.toBeVisible();
  });
});
