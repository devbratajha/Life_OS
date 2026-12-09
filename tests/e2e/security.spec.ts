import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("protected pages redirect to login", async ({ page }) => {
  for (const path of ["/dashboard", "/inbox", "/tasks", "/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?next=/);
  }
});

test("APIs reject unauthenticated requests", async ({ request }) => {
  const calls = [
    request.get("/api/tasks"),
    request.post("/api/captures", { data: { text: "hello" } }),
    request.post("/api/tasks/00000000-0000-0000-0000-000000000000/approve"),
    request.post("/api/search", { data: { q: "x" } }),
  ];
  for (const res of await Promise.all(calls)) {
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe("unauthorized");
  }
});

test("users cannot see or approve each other's tasks", async ({ browser }) => {
  const alice = await browser.newContext();
  const bob = await browser.newContext();
  const a = await alice.newPage();
  const b = await bob.newPage();
  await signUp(a, "Alice");
  await signUp(b, "Bob");

  const created = await a.request.post("/api/captures", { data: { text: "Alice private task tomorrow" } });
  expect(created.status()).toBe(201);
  const taskId = (await created.json()).data.tasks[0].id;

  expect((await b.request.post(`/api/tasks/${taskId}/approve`)).status()).toBe(404);
  expect((await b.request.patch(`/api/tasks/${taskId}`, { data: { title: "hacked" } })).status()).toBe(404);
  const list = await (await b.request.get("/api/tasks?view=all")).json();
  expect(list.data.tasks).toEqual([]);

  // Approval is idempotent for the owner.
  const first = await (await a.request.post(`/api/tasks/${taskId}/approve`)).json();
  const second = await (await a.request.post(`/api/tasks/${taskId}/approve`)).json();
  expect(first.data.alreadyApproved).toBe(false);
  expect(second.data.alreadyApproved).toBe(true);
  await alice.close();
  await bob.close();
});

test("invalid input and uploads are rejected with clear errors", async ({ page }) => {
  await signUp(page);
  const empty = await page.request.post("/api/captures", { data: { text: "   " } });
  expect(empty.status()).toBe(400);

  const badTask = await page.request.post("/api/tasks", { data: { title: "x", priority: "Urgent" } });
  expect(badTask.status()).toBe(400);

  const notImage = await page.request.post("/api/captures", {
    multipart: { image: { name: "x.png", mimeType: "image/png", buffer: Buffer.from("definitely not a png file") } },
  });
  expect(notImage.status()).toBe(415);

  const huge = await page.request.post("/api/captures", {
    multipart: { image: { name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(9 * 1024 * 1024) } },
  });
  expect(huge.status()).toBe(413);

  const badId = await page.request.patch("/api/tasks/not-a-uuid", { data: { title: "x" } });
  expect(badId.status()).toBe(400);
});
