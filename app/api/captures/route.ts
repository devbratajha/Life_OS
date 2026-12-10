import { ApiError, fail, ok, parseJson, withAuth } from "@/lib/api";
import { LIMITS } from "@/lib/constants";
import {
  createImageCapture,
  createTextCapture,
  listRecentCaptures,
  runExtraction,
  tasksForCapture,
} from "@/lib/services/captures";
import { consumeQuota } from "@/lib/services/rate-limit";
import { sniffImageType } from "@/lib/utils/files";
import { textCaptureSchema } from "@/lib/validation/schemas";

// AI extraction can take several seconds, especially for images.
export const maxDuration = 60;

/**
 * POST /api/captures
 *   JSON      { text, source?: "text" | "voice", extract?: boolean }
 *   multipart image=<file>, note?=<text>, extract?="false"
 *
 * Saves the capture first (so nothing is lost), then runs AI extraction.
 * If extraction fails the capture is kept and the error says it can be retried.
 */
export const POST = withAuth(async (ctx, request: Request) => {
  const contentType = request.headers.get("content-type") ?? "";
  await consumeQuota(ctx.supabase, "capture");
  let created;
  let imageBytes: Buffer | undefined;
  let extract = true;

  if (contentType.startsWith("multipart/form-data")) {
    const declared = Number(request.headers.get("content-length") ?? 0);
    if (declared > LIMITS.imageMaxBytes + 256 * 1024) {
      throw new ApiError("payload_too_large", "Images must be 4 MB or smaller.");
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError("invalid_input", "Couldn't read the upload.");
    }
    const file = form.get("image");
    if (!(file instanceof File) || file.size === 0) throw new ApiError("invalid_input", "Attach an image to capture.");
    if (file.size > LIMITS.imageMaxBytes) throw new ApiError("payload_too_large", "Images must be 4 MB or smaller.");

    imageBytes = Buffer.from(await file.arrayBuffer());
    const mimeType = sniffImageType(imageBytes);
    if (!mimeType) throw new ApiError("unsupported_media_type", "Use a JPG, PNG, WebP or HEIC image.");

    const note = typeof form.get("note") === "string" ? String(form.get("note")).trim().slice(0, LIMITS.captureTextMax) : "";
    extract = form.get("extract") !== "false";
    created = await createImageCapture(ctx, { bytes: imageBytes, mimeType, note: note || null });
  } else {
    const body = await parseJson(request, textCaptureSchema);
    extract = body.extract;
    created = await createTextCapture(ctx, { text: body.text, source: body.source });
  }

  const { capture } = created;
  // A repeat of something whose AI step never finished is a retry, not a duplicate.
  const retryable = capture.extraction_status === "failed" || capture.extraction_status === "pending";
  if (created.duplicate && !retryable) {
    return ok({
      capture,
      tasks: await tasksForCapture(ctx, capture.id),
      duplicate: true,
      message:
        capture.extraction_status === "processing"
          ? "This is already being processed."
          : "You captured this a few minutes ago. Showing the earlier result.",
    });
  }
  if (!extract) return ok({ capture, tasks: [], duplicate: false, message: "Saved." }, 201);

  try {
    const result = await runExtraction(ctx, capture.id, imageBytes);
    return ok({ ...result, duplicate: false, message: result.capture.ai_summary }, created.duplicate ? 200 : 201);
  } catch (err) {
    // The capture itself was stored; tell the client which one so it can retry.
    if (err instanceof ApiError) return fail(err.code, err.message, { captureId: capture.id });
    throw err;
  }
});

/** GET /api/captures?limit=20: recent captures with extraction status. */
export const GET = withAuth(async (ctx, request: Request) => {
  const limit = Math.min(Math.max(Number(new URL(request.url).searchParams.get("limit")) || 20, 1), 100);
  return ok(await listRecentCaptures(ctx, limit));
});
