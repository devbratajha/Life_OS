import { expect, type Page } from "@playwright/test";

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

export const PASSWORD = "e2e-password-123";

export async function signUp(page: Page, name = "Test User") {
  const email = uniqueEmail();
  await page.goto("/signup");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  return email;
}

export async function capture(page: Page, text: string) {
  await page.getByRole("textbox", { name: /What do you need to remember/ }).fill(text);
  await page.getByRole("button", { name: "Capture", exact: true }).click();
}
