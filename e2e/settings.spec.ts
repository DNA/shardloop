import { test, expect } from "./fixtures";

test.describe("Settings modal", () => {
  test("opens when settings button is clicked", async ({ freshPage: page }) => {
    await page.getByTestId("settings-btn").click();

    const modal = page.getByTestId("settings-modal");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText("Session Settings");
  });

  test("contains system prompt textarea", async ({ freshPage: page }) => {
    await page.getByTestId("settings-btn").click();

    const promptArea = page.locator("[data-testid='settings-modal'] textarea");
    await expect(promptArea).toBeVisible();

    // Should have the default system prompt
    const value = await promptArea.inputValue();
    expect(value).toContain("master storyteller");
  });

  test("has save and cancel buttons", async ({ freshPage: page }) => {
    await page.getByTestId("settings-btn").click();

    await expect(page.locator("[data-testid='settings-modal'] button:has-text('Save')")).toBeVisible();
    await expect(page.locator("[data-testid='settings-modal'] button:has-text('Cancel')")).toBeVisible();
  });

  test("cancel closes modal without saving changes", async ({ freshPage: page }) => {
    await page.getByTestId("settings-btn").click();

    const modal = page.getByTestId("settings-modal");
    await expect(modal).toBeVisible();

    // Click cancel
    await page.locator("[data-testid='settings-modal'] button:has-text('Cancel')").click();
    await expect(modal).not.toBeVisible();
  });

  test("save closes modal", async ({ freshPage: page }) => {
    await page.getByTestId("settings-btn").click();

    const modal = page.getByTestId("settings-modal");
    await expect(modal).toBeVisible();

    await page.locator("[data-testid='settings-modal'] button:has-text('Save')").click();
    await expect(modal).not.toBeVisible();
  });
});
