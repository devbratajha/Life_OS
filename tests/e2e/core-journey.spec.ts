import { expect, test } from "@playwright/test";
import { capture, PASSWORD, signUp } from "./helpers";

test("registration → login → capture → AI extraction → approval → dashboard → completion", async ({ page }) => {
  const email = await signUp(page, "Priya Nair");

  // Log out and back in (session persistence and login).
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Priya");

  // Capture → extraction → suggestion appears for review (not on the task list yet).
  await capture(page, "Submit machine learning assignment tomorrow, it is important");
  const card = page.getByRole("article", { name: /Submit machine learning assignment/i });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Academics");
  await expect(card).toContainText("Tomorrow");
  await expect(page.getByRole("link", { name: "Open tasks 0" })).toBeVisible(); // not on the list until approved

  // Approve → appears in the dashboard.
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/Added “Submit machine learning assignment/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Coming up" })).toContainText("Submit machine learning assignment");

  // Complete it → stats update.
  await page
    .getByRole("checkbox", { name: /Complete Submit machine learning assignment/ })
    .first()
    .click();
  await expect(page.getByText(/Completed “Submit machine learning assignment/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Completed 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open tasks 0" })).toBeVisible();
  await expect(page.getByText(/Completed\s+Submit machine learning assignment/)).toBeVisible();
});
