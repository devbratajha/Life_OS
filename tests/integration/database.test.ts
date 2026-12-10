/**
 * Integration tests for the database security model, run against the local
 * Supabase stack (`npm run db:start`). Skipped automatically when it isn't running.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.SUPABASE_TEST_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } })
  .then((r) => r.ok)
  .catch(() => false);

async function newUser(tz = "Asia/Kolkata") {
  const client = createClient(URL, KEY, { auth: { persistSession: false } });
  const email = `test-${crypto.randomUUID()}@example.com`;
  const { data, error } = await client.auth.signUp({
    email,
    password: "correct-horse-battery",
    options: { data: { full_name: "Test User", timezone: tz } },
  });
  if (error || !data.user) throw error ?? new Error("signup failed");
  return { client, id: data.user.id };
}

async function insertCapture(c: SupabaseClient, userId: string) {
  const { data, error } = await c
    .from("captures")
    .insert({ user_id: userId, source_type: "text", raw_text: "Pay rent", content_hash: crypto.randomUUID() })
    .select()
    .single();
  if (error) throw error;
  return data;
}

describe.skipIf(!reachable)("database security model", () => {
  let a: Awaited<ReturnType<typeof newUser>>;
  let b: Awaited<ReturnType<typeof newUser>>;

  beforeAll(async () => {
    a = await newUser();
    b = await newUser("Not/AZone");
  });

  it("creates a profile on sign-up with the browser timezone (invalid falls back to UTC)", async () => {
    const { data: pa } = await a.client.from("profiles").select("*").single();
    expect(pa).toMatchObject({ id: a.id, full_name: "Test User", timezone: "Asia/Kolkata" });
    const { data: pb } = await b.client.from("profiles").select("timezone").single();
    expect(pb?.timezone).toBe("UTC");
  });

  it("rejects invalid timezones on update", async () => {
    const { error } = await a.client.from("profiles").update({ timezone: "Mars/Olympus" }).eq("id", a.id);
    expect(error).not.toBeNull();
  });

  it("isolates users from each other's rows", async () => {
    const cap = await insertCapture(a.client, a.id);
    const { data: task } = await a.client
      .from("tasks")
      .insert({ user_id: a.id, capture_id: cap.id, extraction_index: 0, title: "Pay rent", source_type: "text" })
      .select()
      .single();
    expect(task?.status).toBe("pending");

    const { data: seen } = await b.client.from("tasks").select("id").eq("id", task!.id);
    expect(seen).toEqual([]);
    const { data: updated } = await b.client.from("tasks").update({ title: "hacked" }).eq("id", task!.id).select();
    expect(updated).toEqual([]);
    const { error: spoof } = await b.client.from("captures").insert({
      user_id: a.id,
      source_type: "text",
      raw_text: "x",
      content_hash: "x",
    });
    expect(spoof).not.toBeNull();
    // B can't attach a task to A's capture either.
    const { error: attach } = await b.client
      .from("tasks")
      .insert({ user_id: b.id, capture_id: cap.id, extraction_index: 5, title: "x", source_type: "text" });
    expect(attach).not.toBeNull();
  });

  it("never lets AI-extracted tasks be inserted as approved", async () => {
    const cap = await insertCapture(a.client, a.id);
    const { error } = await a.client
      .from("tasks")
      .insert({ user_id: a.id, capture_id: cap.id, extraction_index: 0, title: "x", source_type: "image", status: "approved" });
    expect(error?.message).toMatch(/must start as pending/);
  });

  it("enforces the task lifecycle and maintains timestamps", async () => {
    const cap = await insertCapture(a.client, a.id);
    const { data: t } = await a.client
      .from("tasks")
      .insert({ user_id: a.id, capture_id: cap.id, extraction_index: 0, title: "Lifecycle", source_type: "text" })
      .select()
      .single();

    const skip = await a.client.from("tasks").update({ status: "completed" }).eq("id", t!.id);
    expect(skip.error?.message).toMatch(/Invalid status transition/);

    const approved = await a.client
      .from("tasks")
      .update({ status: "approved", approved_at: "2000-01-01" })
      .eq("id", t!.id)
      .select()
      .single();
    expect(approved.data?.status).toBe("approved");
    expect(approved.data?.approved_at?.startsWith("2000")).toBe(false); // server-controlled

    const done = await a.client.from("tasks").update({ status: "completed" }).eq("id", t!.id).select().single();
    expect(done.data?.completed_at).not.toBeNull();
    const reopened = await a.client.from("tasks").update({ status: "approved" }).eq("id", t!.id).select().single();
    expect(reopened.data?.completed_at).toBeNull();

    const reject = await a.client.from("tasks").update({ status: "rejected" }).eq("id", t!.id);
    expect(reject.error).not.toBeNull(); // approved tasks can't be "rejected"
  });

  it("keeps extraction idempotent per capture", async () => {
    const cap = await insertCapture(a.client, a.id);
    const row = { user_id: a.id, capture_id: cap.id, extraction_index: 0, title: "Once", source_type: "text" };
    await a.client.from("tasks").upsert([row], { onConflict: "capture_id,extraction_index", ignoreDuplicates: true });
    await a.client.from("tasks").upsert([row], { onConflict: "capture_id,extraction_index", ignoreDuplicates: true });
    const { count } = await a.client.from("tasks").select("id", { count: "exact", head: true }).eq("capture_id", cap.id);
    expect(count).toBe(1);
  });

  it("deleting a capture keeps its tasks and detaches them", async () => {
    const cap = await insertCapture(a.client, a.id);
    const { data: t } = await a.client
      .from("tasks")
      .insert({ user_id: a.id, capture_id: cap.id, extraction_index: 0, title: "Survives", source_type: "text" })
      .select()
      .single();
    const del = await a.client.from("captures").delete().eq("id", cap.id);
    expect(del.error).toBeNull();
    const { data: after } = await a.client.from("tasks").select("capture_id, extraction_index").eq("id", t!.id).single();
    expect(after).toEqual({ capture_id: null, extraction_index: null });
    // Re-linking to another capture is still forbidden.
    const other = await insertCapture(a.client, a.id);
    const relink = await a.client.from("tasks").update({ capture_id: other.id }).eq("id", t!.id);
    expect(relink.error?.message).toMatch(/Immutable/);
  });

  it("enforces the AI quota atomically under parallel requests", async () => {
    const results = await Promise.all(
      Array.from({ length: 40 }, () => a.client.rpc("consume_quota", { p_kind: "search", p_per_minute: 8, p_per_day: 200 })),
    );
    expect(results.every((r) => !r.error)).toBe(true);
    expect(results.filter((r) => r.data === "ok")).toHaveLength(8);
    expect(results.filter((r) => r.data === "minute")).toHaveLength(32);
  });

  it("stores images privately per user folder", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const own = await a.client.storage.from("captures").upload(`${a.id}/test.png`, png, { contentType: "image/png" });
    expect(own.error).toBeNull();
    const foreign = await b.client.storage.from("captures").upload(`${a.id}/evil.png`, png, { contentType: "image/png" });
    expect(foreign.error).not.toBeNull();
    const read = await b.client.storage.from("captures").download(`${a.id}/test.png`);
    expect(read.error).not.toBeNull();
    const pdf = await a.client.storage.from("captures").upload(`${a.id}/x.pdf`, png, { contentType: "application/pdf" });
    expect(pdf.error).not.toBeNull();
  });

  it("gives anonymous visitors nothing", async () => {
    const anon = createClient(URL, KEY, { auth: { persistSession: false } });
    const { data } = await anon.from("tasks").select("id");
    expect(data ?? []).toEqual([]);
  });
});
