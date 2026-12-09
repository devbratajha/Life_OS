import { ok, withAuth } from "@/lib/api";
import { rejectTask } from "@/lib/services/tasks";
import { uuidSchema } from "@/lib/validation/schemas";

/** POST /api/tasks/:id/reject: rejects a suggestion (kept for traceability). Idempotent. */
export const POST = withAuth(async (ctx, _req: Request, { params }: RouteContext<"/api/tasks/[id]/reject">) => {
  const id = uuidSchema.parse((await params).id);
  return ok(await rejectTask(ctx, id));
});
