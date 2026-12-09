import "server-only";
import { ApiError, dbError, type AuthedContext } from "@/lib/api";
import { LIMITS, STORAGE_BUCKET, type ImageMimeType } from "@/lib/constants";
import { buildDateContext } from "@/lib/dates";
import { requestExtraction } from "@/lib/gemini/client";
import { parseExtraction } from "@/lib/gemini/normalize";
import { PROMPT_VERSION } from "@/lib/gemini/prompt";
import { getProfile } from "@/lib/services/profile";
import { consumeAiQuota } from "@/lib/services/rate-limit";
import { EXTENSION, sha256, textFingerprint } from "@/lib/utils/files";
import type { Capture, Task } from "@/types/db";

export interface CaptureResult {
  capture: Capture;
  tasks: Task[];
  duplicate: boolean;
}

/** Recent identical submission, if any (prevents accidental double submits). */
async function findDuplicate({ supabase, userId }: AuthedContext, hash: string) {
  const since = new Date(Date.now() - LIMITS.duplicateCaptureWindowMs).toISOString();
  const { data, error } = await supabase
    .from("captures")
    .select("*")
    .eq("user_id", userId)
    .eq("content_hash", hash)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<Capture>();
  if (error) throw dbError(error);
  return data;
}

export async function createTextCapture(
  ctx: AuthedContext,
  input: { text: string; source: "text" | "voice" },
): Promise<{ capture: Capture; duplicate: boolean }> {
  const hash = textFingerprint(input.text);
  const existing = await findDuplicate(ctx, hash);
  if (existing) return { capture: existing, duplicate: true };

  const { data, error } = await ctx.supabase
    .from("captures")
    .insert({ user_id: ctx.userId, source_type: input.source, raw_text: input.text, content_hash: hash })
    .select()
    .single<Capture>();
  if (error) throw dbError(error, "Couldn't save your capture.");
  return { capture: data, duplicate: false };
}

export async function createImageCapture(
  ctx: AuthedContext,
  input: { bytes: Buffer; mimeType: ImageMimeType; note: string | null },
): Promise<{ capture: Capture; duplicate: boolean }> {
  const hash = sha256(input.bytes);
  const existing = await findDuplicate(ctx, hash);
  if (existing) return { capture: existing, duplicate: true };

  // Private bucket; the first folder is the user id (enforced by storage policies).
  const path = `${ctx.userId}/${crypto.randomUUID()}.${EXTENSION[input.mimeType]}`;
  const upload = await ctx.supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, input.bytes, { contentType: input.mimeType, upsert: false });
  if (upload.error) {
    console.error("[storage] upload failed:", upload.error.message);
    throw new ApiError("server_error", "Couldn't upload the image. Please try again.");
  }

  const { data, error } = await ctx.supabase
    .from("captures")
    .insert({
      user_id: ctx.userId,
      source_type: "image",
      raw_text: input.note,
      storage_path: path,
      mime_type: input.mimeType,
      content_hash: hash,
    })
    .select()
    .single<Capture>();
  if (error) {
    await ctx.supabase.storage.from(STORAGE_BUCKET).remove([path]);
    throw dbError(error, "Couldn't save your capture.");
  }
  return { capture: data, duplicate: false };
}

export async function getCapture({ supabase, userId }: AuthedContext, id: string) {
  const { data, error } = await supabase.from("captures").select("*").eq("id", id).eq("user_id", userId).maybeSingle<Capture>();
  if (error) throw dbError(error);
  if (!data) throw new ApiError("not_found", "Capture not found.");
  return data;
}

export async function tasksForCapture({ supabase, userId }: AuthedContext, captureId: string) {
  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", userId)
    .eq("capture_id", captureId)
    .order("extraction_index", { ascending: true })
    .returns<Task[]>();
  if (error) throw dbError(error);
  return data ?? [];
}

/**
 * Runs AI extraction for a capture and stores the results as pending tasks.
 *
 * Safe to call repeatedly: a completed capture returns its existing tasks,
 * a capture being processed is not processed twice, and task inserts are
 * keyed on (capture_id, extraction_index).
 */
export async function runExtraction(
  ctx: AuthedContext,
  captureId: string,
  imageBytes?: Buffer,
): Promise<CaptureResult> {
  const capture = await getCapture(ctx, captureId);

  if (capture.extraction_status === "completed") {
    return { capture, tasks: await tasksForCapture(ctx, capture.id), duplicate: true };
  }
  const staleBefore = new Date(Date.now() - LIMITS.staleProcessingMs).toISOString();
  if (capture.extraction_status === "processing" && capture.updated_at > staleBefore) {
    throw new ApiError("conflict", "This capture is already being processed.");
  }

  await consumeAiQuota(ctx.supabase, ctx.userId, "extract");

  // Claim the capture so concurrent requests can't both run the AI.
  let claim = ctx.supabase
    .from("captures")
    .update({ extraction_status: "processing", extraction_error: null, attempts: capture.attempts + 1 })
    .eq("id", capture.id)
    .eq("user_id", ctx.userId);
  claim =
    capture.extraction_status === "processing"
      ? claim.eq("extraction_status", "processing").lt("updated_at", staleBefore)
      : claim.in("extraction_status", ["pending", "failed"]);
  const claimed = await claim.select().maybeSingle<Capture>();
  if (claimed.error) throw dbError(claimed.error);
  if (!claimed.data) throw new ApiError("conflict", "This capture is already being processed.");

  try {
    const profile = await getProfile(ctx);
    const dateContext = buildDateContext(new Date(), profile.timezone);

    let image: { mimeType: string; data: Buffer } | null = null;
    if (capture.storage_path) {
      let data = imageBytes;
      if (!data) {
        const dl = await ctx.supabase.storage.from(STORAGE_BUCKET).download(capture.storage_path);
        if (dl.error || !dl.data) throw new ApiError("server_error", "Couldn't read the uploaded image.");
        data = Buffer.from(await dl.data.arrayBuffer());
      }
      image = { mimeType: capture.mime_type ?? "image/jpeg", data };
    }

    const { raw, model } = await requestExtraction({
      text: capture.raw_text,
      image,
      source: capture.source_type,
      dateContext,
    });

    const result = parseExtraction(raw, { today: dateContext.today, timezone: profile.timezone });
    if (!result.ok) {
      console.error("[extract] invalid AI output:", result.reason);
      throw new ApiError("ai_invalid_output", "The AI returned an unexpected result. Your capture was saved. Retry it.");
    }

    if (result.tasks.length > 0) {
      const rows = result.tasks.map((t, i) => ({
        ...t,
        user_id: ctx.userId,
        capture_id: capture.id,
        extraction_index: i,
        status: "pending" as const,
        source_type: capture.source_type,
      }));
      const { error } = await ctx.supabase
        .from("tasks")
        .upsert(rows, { onConflict: "capture_id,extraction_index", ignoreDuplicates: true });
      if (error) throw dbError(error, "Couldn't save the extracted tasks.");
    }

    const { data: done, error } = await ctx.supabase
      .from("captures")
      .update({
        extraction_status: "completed",
        actionable: result.actionable,
        ai_summary: result.summary.slice(0, 500),
        ai_model: model,
        prompt_version: PROMPT_VERSION,
      })
      .eq("id", capture.id)
      .select()
      .single<Capture>();
    if (error) throw dbError(error);

    return { capture: done, tasks: await tasksForCapture(ctx, capture.id), duplicate: false };
  } catch (err) {
    const message = err instanceof ApiError ? err.message : "Extraction failed. Your capture was saved. Retry it.";
    await ctx.supabase
      .from("captures")
      .update({ extraction_status: "failed", extraction_error: message.slice(0, 500) })
      .eq("id", capture.id);
    throw err;
  }
}

export async function listRecentCaptures({ supabase, userId }: AuthedContext, limit = 20) {
  const { data, error } = await supabase
    .from("captures")
    .select("*, tasks(count)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<(Capture & { tasks: { count: number }[] })[]>();
  if (error) throw dbError(error);
  return (data ?? []).map(({ tasks, ...c }) => ({ ...c, task_count: tasks?.[0]?.count ?? 0 }));
}

export type CaptureWithCount = Awaited<ReturnType<typeof listRecentCaptures>>[number];

export async function deleteCapture(ctx: AuthedContext, id: string) {
  const capture = await getCapture(ctx, id);
  const { error } = await ctx.supabase.from("captures").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) throw dbError(error);
  if (capture.storage_path) await ctx.supabase.storage.from(STORAGE_BUCKET).remove([capture.storage_path]);
}

export async function signedImageUrl(ctx: AuthedContext, id: string) {
  const capture = await getCapture(ctx, id);
  if (!capture.storage_path) throw new ApiError("not_found", "This capture has no image.");
  const { data, error } = await ctx.supabase.storage.from(STORAGE_BUCKET).createSignedUrl(capture.storage_path, 300);
  if (error || !data) throw new ApiError("server_error", "Couldn't load the image.");
  return data.signedUrl;
}
