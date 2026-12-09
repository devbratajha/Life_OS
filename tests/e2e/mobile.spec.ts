import { expect, test } from "@playwright/test";
import { capture, signUp } from "./helpers";

test("mobile layout: bottom navigation, quick capture, no horizontal scroll", async ({ page }) => {
  await signUp(page);
  for (const path of ["/dashboard", "/inbox", "/tasks", "/calendar", "/search", "/settings"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
  }

  await page.goto("/dashboard");
  const tabs = page.getByRole("navigation", { name: "Main" }).last();
  await tabs.getByRole("link", { name: "Tasks" }).click();
  await expect(page).toHaveURL(/\/tasks/);

  await page.getByRole("button", { name: "Quick capture" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("Call mom tomorrow");
  await dialog.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(dialog.getByRole("article", { name: /Call mom/ })).toBeVisible();
});

test("dashboard quick capture works on a phone", async ({ page }) => {
  await signUp(page);
  await capture(page, "Water the plants today");
  await expect(page.getByRole("article", { name: /Water the plants/ })).toBeVisible();
});
