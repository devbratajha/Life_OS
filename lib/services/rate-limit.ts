import "server-only";
import { ApiError, dbError } from "@/lib/api";
import { LIMITS } from "@/lib/constants";
import type { ServerSupabase } from "@/lib/supabase/server";

type AiKind = "extract" | "search" | "summary";

/**
 * Per-user AI rate limit backed by the ai_requests table. It works on
 * serverless deployments with no extra infrastructure. Records the call when allowed.
 */
export async function consumeAiQuota(supabase: ServerSupabase, userId: string, kind: AiKind) {
  const now = Date.now();
  const minuteAgo = new Date(now - 60_000).toISOString();
  const dayAgo = new Date(now - 86_400_000).toISOString();

  const [minute, day] = await Promise.all([
    supabase.from("ai_requests").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", minuteAgo),
    supabase.from("ai_requests").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", dayAgo),
  ]);
  if (minute.error || day.error) throw dbError(minute.error ?? day.error);

  if ((minute.count ?? 0) >= LIMITS.aiPerMinute) {
    throw new ApiError("rate_limited", "You're sending captures quickly. Wait a minute and retry; nothing was lost.");
  }
  if ((day.count ?? 0) >= LIMITS.aiPerDay) {
    throw new ApiError("rate_limited", "Daily AI limit reached. Your captures are saved and can be processed tomorrow.");
  }

  const { error } = await supabase.from("ai_requests").insert({ user_id: userId, kind });
  if (error) throw dbError(error);
}
