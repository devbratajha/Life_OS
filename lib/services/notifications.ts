import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dbError, type AuthedContext } from "@/lib/api";
import { computeReminders } from "@/lib/notifications/reminders";
import { getProfile } from "@/lib/services/profile";
import type { Notification, Profile, Task } from "@/types/db";

const TASK_COLUMNS = "id, title, due_date, due_at, status, amount, currency";

/**
 * Creates any reminders that are now due for one user. Idempotent thanks to
 * the (user_id, dedupe_key) unique constraint. Works with either the user's
 * own client (RLS) or the service-role client used by the cron job.
 */
export async function syncRemindersFor(
  supabase: SupabaseClient,
  userId: string,
  prefs: Pick<Profile, "timezone" | "reminder_lead_days" | "notify_overdue">,
  now = new Date(),
) {
  const { data: tasks, error } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS)
    .eq("user_id", userId)
    .eq("status", "approved")
    .not("due_date", "is", null)
    .limit(1000)
    .returns<Task[]>();
  if (error) throw dbError(error);

  const drafts = computeReminders(tasks ?? [], prefs, now);
  if (drafts.length === 0) return 0;

  const { error: insertError } = await supabase.from("notifications").upsert(
    drafts.map((d) => ({ ...d, user_id: userId, scheduled_at: now.toISOString() })),
    { onConflict: "user_id,dedupe_key", ignoreDuplicates: true },
  );
  if (insertError) throw dbError(insertError);
  return drafts.length;
}

export async function syncReminders(ctx: AuthedContext) {
  const profile = await getProfile(ctx);
  return syncRemindersFor(ctx.supabase, ctx.userId, profile);
}

export async function listNotifications({ supabase, userId }: AuthedContext, limit = 20) {
  const [list, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .lte("scheduled_at", new Date().toISOString())
      .order("scheduled_at", { ascending: false })
      .limit(limit)
      .returns<Notification[]>(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_read", false),
  ]);
  if (list.error) throw dbError(list.error);
  if (unread.error) throw dbError(unread.error);
  return { notifications: list.data ?? [], unread: unread.count ?? 0 };
}

export async function markNotificationsRead({ supabase, userId }: AuthedContext, ids: string[] | "all") {
  let q = supabase.from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
  if (ids !== "all") q = q.in("id", ids);
  const { error } = await q;
  if (error) throw dbError(error);
}
