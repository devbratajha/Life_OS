import { NotificationPanel } from "@/components/layout/notification-panel";
import { requireContext } from "@/lib/auth";
import { listNotifications, syncReminders } from "@/lib/services/notifications";

/** Server part: brings reminders up to date, then hands the list to the client panel. */
export async function NotificationBell() {
  const ctx = await requireContext();
  try {
    await syncReminders(ctx);
  } catch {
    // Reminders are best-effort here; the cron job also creates them.
  }
  const { notifications, unread } = await listNotifications(ctx);
  return <NotificationPanel notifications={notifications} unread={unread} now={new Date().toISOString()} />;
}
