import { ok, withAuth } from "@/lib/api";
import { writeWeeklySummary } from "@/lib/gemini/summary";
import { getProfile } from "@/lib/services/profile";
import { consumeAiQuota } from "@/lib/services/rate-limit";
import { getDashboardTasks } from "@/lib/services/tasks";
import { buildWeeklyStats } from "@/lib/tasks/insights";

/**
 * POST /api/summary: AI-written weekly review.
 * Statistics are computed from the database first; the AI only phrases them.
 */
export const POST = withAuth(async (ctx) => {
  const [profile, data] = await Promise.all([getProfile(ctx), getDashboardTasks(ctx)]);
  const stats = buildWeeklyStats(data.recentlyCompleted, data.open, new Date(), profile.timezone);
  await consumeAiQuota(ctx.supabase, ctx.userId, "summary");
  return ok({ summary: await writeWeeklySummary(stats), stats });
});
