import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncRemindersFor } from "@/lib/services/notifications";
import { isValidTimeZone } from "@/lib/dates";
import type { Profile } from "@/types/db";

export const maxDuration = 60;

/**
 * GET /api/cron/reminders: scheduled job (Vercel Cron, see vercel.json).
 * Creates due-soon / due-today / overdue reminders for every user, so they
 * exist even if the user hasn't opened the app. Protected by CRON_SECRET.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || auth.length !== expected.length || !timingSafeEqual(Buffer.from(auth), Buffer.from(expected))) {
    return NextResponse.json({ ok: false, error: { code: "unauthorized", message: "Unauthorized" } }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  let users = 0;
  let evaluated = 0;
  let failures = 0;
  const pageSize = 500;

  for (let from = 0; ; from += pageSize) {
    const { data: profiles, error } = await admin
      .from("profiles")
      .select("id, timezone, reminder_lead_days, notify_overdue")
      .range(from, from + pageSize - 1)
      .returns<Profile[]>();
    if (error) {
      console.error("[cron] profiles query failed:", error.code);
      return NextResponse.json({ ok: false, error: { code: "server_error", message: "Query failed" } }, { status: 500 });
    }
    for (const p of profiles ?? []) {
      try {
        evaluated += await syncRemindersFor(
          admin,
          p.id,
          { ...p, timezone: isValidTimeZone(p.timezone) ? p.timezone : "UTC" },
          now,
        );
        users++;
      } catch {
        failures++;
      }
    }
    if (!profiles || profiles.length < pageSize) break;
  }

  return NextResponse.json({ ok: true, data: { users, evaluated, failures } });
}
