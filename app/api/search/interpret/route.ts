import { z } from "zod";
import { ok, parseJson, withAuth } from "@/lib/api";
import { interpretSearch } from "@/lib/gemini/interpret-search";
import { getProfile } from "@/lib/services/profile";
import { consumeAiQuota } from "@/lib/services/rate-limit";

const schema = z.object({ query: z.string().trim().min(2, "Type what you're looking for").max(300) });

/**
 * POST /api/search/interpret { query }: natural-language search.
 * Gemini converts the sentence into filters; the client then runs a normal
 * database search with them. Only called when the user explicitly asks.
 */
export const POST = withAuth(async (ctx, request: Request) => {
  const { query } = await parseJson(request, schema);
  await consumeAiQuota(ctx.supabase, ctx.userId, "search");
  const profile = await getProfile(ctx);
  return ok(await interpretSearch(query, profile.timezone));
});
