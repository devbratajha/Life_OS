import { ApiError, ok, withAuth } from "@/lib/api";
import { LIMITS } from "@/lib/constants";
import { transcribeAudio } from "@/lib/gemini/transcribe";
import { consumeQuota } from "@/lib/services/rate-limit";
import { sniffAudioType } from "@/lib/utils/files";

export const maxDuration = 60;

/**
 * POST /api/transcribe (multipart `audio=<file>`)
 * Fallback speech-to-text for browsers where the Web Speech API is unavailable
 * or blocked (e.g. Firefox, Brave, or networks blocking Google's speech endpoint).
 */
export const POST = withAuth(async (ctx, request: Request) => {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > LIMITS.imageMaxBytes + 256 * 1024) {
    throw new ApiError("payload_too_large", "Voice recordings must be 4 MB or smaller.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError("invalid_input", "Couldn't read the audio upload.");
  }

  const file = form.get("audio");
  if (!(file instanceof File) || file.size === 0) {
    throw new ApiError("invalid_input", "Record some audio first.");
  }
  if (file.size > LIMITS.imageMaxBytes) {
    throw new ApiError("payload_too_large", "Voice recordings must be 4 MB or smaller.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffAudioType(bytes);
  if (!mimeType) {
    throw new ApiError("unsupported_media_type", "Unsupported audio format.");
  }

  await consumeQuota(ctx.supabase, "extract");
  const transcript = await transcribeAudio({ mimeType, data: bytes });
  return ok({ transcript });
});
