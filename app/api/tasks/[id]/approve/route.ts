import { ApiError, flattenZod, ok, withAuth } from "@/lib/api";
import { approveTask } from "@/lib/services/tasks";
import { updateTaskSchema, uuidSchema } from "@/lib/validation/schemas";

/**
 * POST /api/tasks/:id/approve
 * Optional body: the same fields as PATCH, applied before approving ("save & approve").
 * Idempotent: repeating the request returns the approved task without changes.
 */
export const POST = withAuth(async (ctx, request: Request, { params }: RouteContext<"/api/tasks/[id]/approve">) => {
  const id = uuidSchema.parse((await params).id);

  let edits;
  const text = (await request.text()).trim();
  if (text && text !== "{}") {
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new ApiError("invalid_input", "Request body must be valid JSON.");
    }
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success)
      throw new ApiError("invalid_input", parsed.error.issues[0]?.message ?? "Invalid input.", flattenZod(parsed.error));
    edits = parsed.data;
  }

  const { task, alreadyApproved } = await approveTask(ctx, id, edits);
  return ok({ task, alreadyApproved });
});
