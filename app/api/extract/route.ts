import { ok, parseJson, withAuth } from "@/lib/api";
import { runExtraction } from "@/lib/services/captures";
import { extractRequestSchema } from "@/lib/validation/schemas";

export const maxDuration = 60;

/**
 * POST /api/extract { captureId }
 * (Re)runs AI extraction for a saved capture. Used to retry failed captures.
 * Idempotent: an already-processed capture returns its existing tasks.
 */
export const POST = withAuth(async (ctx, request: Request) => {
  const { captureId } = await parseJson(request, extractRequestSchema);
  const result = await runExtraction(ctx, captureId);
  return ok({ ...result, message: result.capture.ai_summary });
});
