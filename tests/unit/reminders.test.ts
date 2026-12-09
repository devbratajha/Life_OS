import { describe, expect, it } from "vitest";
import { zonedTimeToUtc } from "@/lib/dates";
import { computeReminders } from "@/lib/notifications/reminders";

const tz = "Asia/Kolkata";
const now = new Date("2026-12-09T06:00:00Z"); // 11:30 local on Dec 9
const prefs = { timezone: tz, reminder_lead_days: 2, notify_overdue: true };
const task = (id: string, due_date: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Task ${id}`,
  due_date,
  due_at: null,
  status: "approved" as const,
  amount: null,
  currency: null,
  ...extra,
});

describe("computeReminders", () => {
  it("creates overdue, due-today and due-soon reminders within the lead time", () => {
    const r = computeReminders(
      [task("a", "2026-12-07"), task("b", "2026-12-09"), task("c", "2026-12-11"), task("d", "2026-12-12"), task("e", null)],
      prefs,
      now,
    );
    expect(r.map((x) => [x.task_id, x.notification_type])).toEqual([
      ["a", "overdue"],
      ["b", "due_today"],
      ["c", "due_soon"],
    ]);
  });

  it("uses stable dedupe keys so repeated runs don't duplicate", () => {
    const a = computeReminders([task("a", "2026-12-09")], prefs, now);
    const b = computeReminders([task("a", "2026-12-09")], prefs, new Date(now.getTime() + 3600_000));
    expect(a[0].dedupe_key).toBe(b[0].dedupe_key);
  });

  it("respects preferences and ignores non-approved tasks", () => {
    const r = computeReminders(
      [task("a", "2026-12-07"), task("c", "2026-12-10"), task("p", "2026-12-09", { status: "pending" })],
      { timezone: tz, reminder_lead_days: 0, notify_overdue: false },
      now,
    );
    expect(r).toEqual([]);
  });

  it("treats a timed deadline that already passed today as overdue", () => {
    const due_at = zonedTimeToUtc("2026-12-09", "09:00", tz).toISOString();
    const [r] = computeReminders([task("t", "2026-12-09", { due_at })], prefs, now);
    expect(r.notification_type).toBe("overdue");
  });
});
