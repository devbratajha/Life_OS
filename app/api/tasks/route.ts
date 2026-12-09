import { ok, parseJson, withAuth } from "@/lib/api";
import { createTask, listTasks } from "@/lib/services/tasks";
import { createTaskSchema, taskQuerySchema } from "@/lib/validation/schemas";

/**
 * GET /api/tasks?view=active|completed|pending|rejected|all&category=&priority=&q=&from=&to=&sort=&limit=&offset=
 */
export const GET = withAuth(async (ctx, request: Request) => {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = taskQuerySchema.parse(params);
  return ok(await listTasks(ctx, query));
});

/** POST /api/tasks: create a task manually (no AI, no review needed). */
export const POST = withAuth(async (ctx, request: Request) => {
  const input = await parseJson(request, createTaskSchema);
  return ok(await createTask(ctx, input), 201);
});
