import { test, expect } from "@playwright/test";

test.describe("Chat interaction", () => {
  test("typing and sending a message adds it to the chat", async ({ page }) => {
    await page.goto("/");
    const textarea = page.getByTestId("input-textarea");
    const sendBtn = page.getByTestId("send-btn");

    await textarea.fill("I enter the dark cave");
    await sendBtn.click();

    // User message should appear
    const userMsg = page.getByTestId("message-user").first();
    await expect(userMsg).toBeVisible();
    await expect(userMsg).toContainText("I enter the dark cave");

    // Input should be cleared
    await expect(textarea).toHaveValue("");
  });

  test("Enter key sends the message", async ({ page }) => {
    await page.goto("/");
    const textarea = page.getByTestId("input-textarea");

    await textarea.fill("I look around");
    await textarea.press("Enter");

    const userMsg = page.getByTestId("message-user").first();
    await expect(userMsg).toBeVisible();
    await expect(userMsg).toContainText("I look around");
  });

  test("Shift+Enter adds a newline instead of sending", async ({ page }) => {
    await page.goto("/");
    const textarea = page.getByTestId("input-textarea");

    await textarea.fill("Line one");
    await textarea.press("Shift+Enter");
    await textarea.type("Line two");

    // Should NOT have sent (no user message)
    const userMsgs = page.getByTestId("message-user");
    await expect(userMsgs).toHaveCount(0);

    // Textarea should contain both lines
    const value = await textarea.inputValue();
    expect(value).toContain("Line one");
    expect(value).toContain("Line two");
  });

  test("empty state disappears after first message", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("empty-state")).toBeVisible();

    const textarea = page.getByTestId("input-textarea");
    await textarea.fill("Start");
    await textarea.press("Enter");

    await expect(page.getByTestId("empty-state")).not.toBeVisible();
  });
});
