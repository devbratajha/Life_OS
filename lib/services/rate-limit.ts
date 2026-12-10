import "server-only";
import { ApiError, dbError } from "@/lib/api";
import { LIMITS } from "@/lib/constants";
import type { ServerSupabase } from "@/lib/supabase/server";

type QuotaKind = "extract" | "search" | "summary" | "capture";

const QUOTAS: Record<QuotaKind, { perMinute: number; perDay: number }> = {
  extract: { perMinute: LIMITS.aiPerMinute, perDay: LIMITS.aiPerDay },
  search: { perMinute: LIMITS.aiPerMinute, perDay: LIMITS.aiPerDay },
  summary: { perMinute: 3, perDay: 30 },
  // New captures (including image uploads), independent of AI usage.
  capture: { perMinute: 20, perDay: 500 },
};

/**
 * Per-user quota, checked and recorded atomically in Postgres
 * (public.consume_quota uses a per-user lock, so parallel requests can't
 * slip past the limit). Works on serverless without extra infrastructure.
 */
export async function consumeQuota(supabase: ServerSupabase, kind: QuotaKind) {
  const { perMinute, perDay } = QUOTAS[kind];
  const { data, error } = await supabase.rpc("consume_quota", { p_kind: kind, p_per_minute: perMinute, p_per_day: perDay });
  if (error) throw dbError(error);
  if (data === "minute") {
    throw new ApiError("rate_limited", "You're going a bit fast. Wait a minute and try again; nothing was lost.");
  }
  if (data === "day") {
    throw new ApiError("rate_limited", "Daily limit reached. Your captures are saved and can be processed tomorrow.");
  }
}
