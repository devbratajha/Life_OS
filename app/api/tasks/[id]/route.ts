import { ok, parseJson, withAuth } from "@/lib/api";
import { deleteTask, getTask, updateTask } from "@/lib/services/tasks";
import { updateTaskSchema, uuidSchema } from "@/lib/validation/schemas";

type Ctx = RouteContext<"/api/tasks/[id]">;
const taskId = async ({ params }: Ctx) => uuidSchema.parse((await params).id);

export const GET = withAuth(async (ctx, _req: Request, route: Ctx) => ok(await getTask(ctx, await taskId(route))));

/** PATCH /api/tasks/:id: edit fields, or complete/reopen via { status }. */
export const PATCH = withAuth(async (ctx, request: Request, route: Ctx) => {
  const id = await taskId(route);
  const input = await parseJson(request, updateTaskSchema);
  return ok(await updateTask(ctx, id, input));
});

export const DELETE = withAuth(async (ctx, _req: Request, route: Ctx) => {
  const id = await taskId(route);
  await deleteTask(ctx, id);
  return ok({ id });
});
