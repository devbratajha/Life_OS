import { z } from "zod";
import { ok, parseJson, withAuth } from "@/lib/api";
import { listNotifications, markNotificationsRead, syncReminders } from "@/lib/services/notifications";
import { uuidSchema } from "@/lib/validation/schemas";

/** GET /api/notifications: brings reminders up to date, then lists recent notifications. */
export const GET = withAuth(async (ctx) => {
  await syncReminders(ctx);
  return ok(await listNotifications(ctx));
});

const markSchema = z.object({ ids: z.union([z.array(uuidSchema).min(1).max(100), z.literal("all")]) });

/** PATCH /api/notifications { ids: [...] | "all" }: mark as read. */
export const PATCH = withAuth(async (ctx, request: Request) => {
  const { ids } = await parseJson(request, markSchema);
  await markNotificationsRead(ctx, ids);
  return ok({ ids });
});
