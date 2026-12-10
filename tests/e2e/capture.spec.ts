import path from "node:path";
import { expect, test } from "@playwright/test";
import { capture, signUp } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signUp(page);
});

test("multiple tasks can be approved, edited or rejected individually", async ({ page }) => {
  await capture(page, "Buy groceries tomorrow, submit project report today and call my professor");
  await expect(page.getByText("Found 3 tasks")).toBeVisible();

  await page
    .getByRole("article", { name: /Buy groceries/ })
    .getByRole("button", { name: "Approve" })
    .click();
  await page
    .getByRole("article", { name: /Call my professor/i })
    .getByRole("button", { name: "Reject" })
    .click();

  const report = page.getByRole("article", { name: /Submit project report/ });
  await report.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Submit final project report");
  await dialog.getByLabel("Priority").selectOption("High");
  await dialog.getByRole("button", { name: "Save & approve" }).click();
  await expect(page.getByText(/Added “Submit final project report”/).first()).toBeVisible();

  await page.goto("/tasks");
  await expect(page.getByText("Buy groceries")).toBeVisible();
  await expect(page.getByText("Submit final project report")).toBeVisible();
  await expect(page.getByText(/call my professor/i)).toHaveCount(0); // rejected tasks never appear as active

  await page.goto("/tasks?view=rejected");
  await expect(page.getByText(/call my professor/i)).toBeVisible();
});

test("bulk approve from the inbox", async ({ page }) => {
  await page.goto("/inbox");
  await capture(page, "Pay rent tomorrow and book dentist appointment");
  await expect(page.getByText(/Found 2 tasks/)).toBeVisible();
  await page.getByRole("button", { name: "Approve all (2)" }).click();
  await expect(page.getByText("Nothing to review")).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByText("Pay rent")).toBeVisible();
  await expect(page.getByText("Book dentist appointment")).toBeVisible();
});

test("non-actionable text creates no tasks and says so", async ({ page }) => {
  await capture(page, "The weather is beautiful today.");
  await expect(page.getByText("No actionable tasks found.")).toBeVisible();
  await page.goto("/inbox");
  await expect(page.getByText("Nothing to review")).toBeVisible();
  await expect(page.getByText("No tasks found")).toBeVisible();
});

test("submitting the same text twice does not duplicate tasks", async ({ page }) => {
  await capture(page, "Renew passport tomorrow");
  await expect(page.getByText("Found 1 task")).toBeVisible();
  await capture(page, "renew   passport tomorrow");
  await expect(page.getByText(/You captured this recently/)).toBeVisible();
  await page.goto("/inbox");
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("an AI outage keeps the capture and allows retrying", async ({ page }) => {
  await capture(page, "simulate ai outage: pay the gas bill tomorrow");
  await expect(page.getByText(/temporarily unavailable. Your capture was saved/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await page.goto("/inbox");
  await expect(page.getByText("simulate ai outage: pay the gas bill tomorrow")).toBeVisible();
  await expect(page.getByText("Failed")).toBeVisible();
});

test("image capture uploads privately and runs extraction", async ({ page }) => {
  await page.goto("/inbox");
  await page.getByRole("tab", { name: "Image" }).click();
  await page.getByLabel("Choose image").setInputFiles(path.join(__dirname, "fixtures/sample.png"));
  await expect(page.getByAltText("Selected image preview")).toBeVisible();
  await page.getByRole("textbox", { name: /Optional note/ }).fill("Pay electricity bill tomorrow");
  await page.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(page.getByText(/Found 1 task/)).toBeVisible();

  const card = page.getByRole("article", { name: /Pay electricity bill/ });
  await expect(card).toContainText("Finance");
  const img = page.getByAltText("Captured image").first();
  await expect(img).toBeVisible();
  // The image is served through a short-lived signed URL, never publicly.
  // It loads via a redirect, so wait for it to finish loading rather than checking once.
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth), { timeout: 10_000 })
    .toBeGreaterThan(0);
});

test("unsupported files are rejected in the browser", async ({ page }) => {
  await page.goto("/inbox");
  await page.getByRole("tab", { name: "Image" }).click();
  await page
    .getByLabel("Choose image")
    .setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByText(/file type isn't supported/)).toBeVisible();
});

test("manual tasks, filters, completion and reopening", async ({ page }) => {
  await page.goto("/tasks");
  for (const [title, category] of [
    ["Pay credit card bill", "Finance"],
    ["Gym session", "Health & Fitness"],
  ]) {
    await page.getByRole("button", { name: "New task" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill(title);
    await dialog.getByLabel("Category").selectOption(category);
    await dialog.getByRole("button", { name: "Add task" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: `Complete ${title}` }).or(page.getByRole("checkbox", { name: `Complete ${title}` })),
    ).toBeVisible();
  }

  await page.getByLabel("Category").selectOption("Finance");
  await expect(page).toHaveURL(/category=Finance/);
  await expect(page.getByText("Pay credit card bill")).toBeVisible();
  await expect(page.getByText("Gym session")).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Complete Pay credit card bill" }).click();
  await expect(page.getByText("Completed “Pay credit card bill”")).toBeVisible();
  await page.getByRole("tab", { name: "Completed" }).click();
  await page.getByRole("checkbox", { name: "Reopen Pay credit card bill" }).click();
  await expect(page.getByText("Reopened “Pay credit card bill”")).toBeVisible();
});

test("deleting a capture keeps the tasks already approved from it", async ({ page }) => {
  await page.goto("/inbox");
  await capture(page, "Return library books tomorrow");
  await page
    .getByRole("article", { name: /Return library books/ })
    .getByRole("button", { name: "Approve" })
    .click();
  await expect(page.getByText(/Added “Return library books/).first()).toBeVisible();
  await page.getByRole("button", { name: "Delete capture" }).first().click();
  await expect(page.getByText("Capture deleted")).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByText("Return library books")).toBeVisible();
});

test("re-submitting after an AI failure retries instead of reporting no tasks", async ({ page }) => {
  await capture(page, "simulate ai outage: renew insurance tomorrow");
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
  await capture(page, "simulate ai outage: renew insurance tomorrow");
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
  await expect(page.getByText("No actionable tasks found.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("large photos are compressed in the browser before upload", async ({ page }) => {
  await page.goto("/inbox");
  await page.getByRole("tab", { name: "Image" }).click();
  // Build a ~10 MB noisy PNG in the page (too big for the 4 MB upload limit) and select it.
  const rawSize = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = c.height = 1800;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(c.width, c.height);
    for (let i = 0; i < img.data.length; i++) img.data[i] = i % 4 === 3 ? 255 : (Math.random() * 255) | 0;
    ctx.putImageData(img, 0, 0);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "photo.png", { type: "image/png" }));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return blob.size;
  });
  expect(rawSize).toBeGreaterThan(4 * 1024 * 1024);
  await expect(page.getByAltText("Selected image preview")).toBeVisible({ timeout: 20_000 });
  const shown = await page.getByText(/MB$/).first().textContent();
  expect(parseFloat(shown!)).toBeLessThan(4);
  await page.getByRole("textbox", { name: /Optional note/ }).fill("Pay water bill tomorrow");
  await page.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(page.getByText(/Found 1 task/)).toBeVisible();
});
