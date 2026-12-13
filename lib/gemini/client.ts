import "server-only";
import { ApiError as GeminiApiError, GoogleGenAI } from "@google/genai";
import { ApiError } from "@/lib/api";
import { geminiEnv } from "@/lib/env";
import { fakeExtraction } from "@/lib/gemini/fake";
import { buildUserPrompt, EXTRACTION_JSON_SCHEMA, EXTRACTION_SYSTEM_PROMPT } from "@/lib/gemini/prompt";

let client: GoogleGenAI | null = null;

function getClient(apiKey: string) {
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export interface ExtractionInput {
  text: string | null;
  image: { mimeType: string; data: Buffer } | null;
  source: "text" | "image" | "voice";
  dateContext: Parameters<typeof buildUserPrompt>[0]["dateContext"];
}

/**
 * Sends a capture to Gemini and returns the raw JSON text. The caller
 * validates it: model output is never trusted directly.
 */
export async function requestExtraction(input: ExtractionInput): Promise<{ raw: string; model: string }> {
  if (fakeAiEnabled()) return { raw: JSON.stringify(fakeExtraction(input)), model: "fake" };
  return generateJson({
    system: EXTRACTION_SYSTEM_PROMPT,
    user: buildUserPrompt({
      text: input.text,
      hasImage: Boolean(input.image),
      source: input.source,
      dateContext: input.dateContext,
    }),
    schema: EXTRACTION_JSON_SCHEMA,
    image: input.image,
    notConfiguredMessage: "AI extraction isn't configured yet. Your capture was saved. Add tasks manually or retry later.",
  });
}

/**
 * One structured-output Gemini call with a single retry on rate limits and
 * server errors. Returns raw JSON text for the caller to validate.
 */
export async function generateJson(opts: {
  system: string;
  user: string;
  schema: unknown;
  image?: { mimeType: string; data: Buffer } | null;
  media?: { mimeType: string; data: Buffer } | null;
  timeoutMs?: number;
  notConfiguredMessage?: string;
}): Promise<{ raw: string; model: string }> {
  const { apiKey, model } = geminiEnv();
  if (!apiKey) throw new ApiError("ai_not_configured", opts.notConfiguredMessage ?? "AI features aren't configured yet.");

  const parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] = [{ text: opts.user }];
  const attachment = opts.media ?? opts.image;
  if (attachment) parts.push({ inlineData: { mimeType: attachment.mimeType, data: attachment.data.toString("base64") } });

  const call = () =>
    getClient(apiKey).models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: opts.system,
        responseMimeType: "application/json",
        responseJsonSchema: opts.schema,
        // Two attempts (+1.2 s pause) must finish inside the 60 s Vercel function limit.
        httpOptions: { timeout: opts.timeoutMs ?? 24_000 },
      },
    });

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await call();
      const raw = response.text;
      if (!raw) throw new ApiError("ai_invalid_output", "The AI returned an empty response. Please retry.");
      return { raw, model };
    } catch (err) {
      lastError = err;
      if (!isRetryable(err) || attempt === 1) break;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  throw toApiError(lastError);
}

function isRetryable(err: unknown) {
  return err instanceof GeminiApiError && (err.status === 429 || err.status >= 500);
}

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof GeminiApiError) {
    console.error("[gemini] API error", err.status);
    if (err.status === 429)
      return new ApiError("rate_limited", "The AI service is busy right now. Your capture was saved. Retry in a minute.");
    if (err.status === 400) return new ApiError("ai_invalid_output", "The AI couldn't process this input.");
    if (err.status === 401 || err.status === 403)
      return new ApiError("ai_not_configured", "The AI API key is invalid or lacks access.");
    return new ApiError("ai_unavailable", "The AI service is temporarily unavailable. Your capture was saved. Retry shortly.");
  }
  console.error("[gemini] request failed:", err instanceof Error ? err.name : "unknown");
  return new ApiError("ai_unavailable", "Couldn't reach the AI service. Your capture was saved. Retry shortly.");
}

/** Deterministic stand-in for automated tests only. Never enabled in production. */
export function fakeAiEnabled() {
  return process.env.LIFEOS_FAKE_AI === "1" && process.env.VERCEL_ENV !== "production";
}
