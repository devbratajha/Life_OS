import "server-only";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import { LIMITS, type AudioMimeType } from "@/lib/constants";
import { fakeAiEnabled, generateJson } from "@/lib/gemini/client";

const SYSTEM = `You transcribe a user's short voice memo into plain text for a personal task manager.
Transcribe verbatim in the speaker's language, adding basic punctuation. Ignore silence or background noise.
If there is no intelligible speech, return {"transcript": ""}.
Return ONLY JSON matching {"transcript": "..."}.`;

const JSON_SCHEMA = {
  type: "object",
  properties: { transcript: { type: "string" } },
  required: ["transcript"],
} as const;

const resultSchema = z.object({
  transcript: z.string().trim().max(LIMITS.captureTextMax),
});

/** Transcribes recorded audio via Gemini when browser Web Speech API is unavailable or blocked. */
export async function transcribeAudio(audio: { mimeType: AudioMimeType; data: Buffer }): Promise<string> {
  if (fakeAiEnabled()) return "Remind me to complete my DSA assignment tomorrow";
  const { raw } = await generateJson({
    system: SYSTEM,
    user: "Transcribe the attached audio recording.",
    schema: JSON_SCHEMA,
    media: audio,
    timeoutMs: 24_000,
    notConfiguredMessage: "Voice transcription isn't configured yet. You can type your note instead.",
  });
  try {
    const parsed = resultSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data.transcript;
  } catch {}
  throw new ApiError("ai_invalid_output", "Couldn't transcribe that recording. Try again or type instead.");
}
