import { ok, withAuth } from "@/lib/api";
import { restoreTask } from "@/lib/services/tasks";
import { uuidSchema } from "@/lib/validation/schemas";

/** POST /api/tasks/:id/restore: moves a rejected suggestion back to the review queue. */
export const POST = withAuth(async (ctx, _req: Request, { params }: RouteContext<"/api/tasks/[id]/restore">) => {
  const id = uuidSchema.parse((await params).id);
  return ok(await restoreTask(ctx, id));
});
