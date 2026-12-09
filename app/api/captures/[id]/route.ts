import { ok, withAuth } from "@/lib/api";
import { deleteCapture } from "@/lib/services/captures";
import { uuidSchema } from "@/lib/validation/schemas";

/** DELETE /api/captures/:id: removes a capture and its image. Its approved tasks are kept. */
export const DELETE = withAuth(async (ctx, _req: Request, { params }: RouteContext<"/api/captures/[id]">) => {
  const id = uuidSchema.parse((await params).id);
  await deleteCapture(ctx, id);
  return ok({ id });
});
