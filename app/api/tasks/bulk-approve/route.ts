import { ok, parseJson, withAuth } from "@/lib/api";
import { bulkApprove } from "@/lib/services/tasks";
import { bulkIdsSchema } from "@/lib/validation/schemas";

/** POST /api/tasks/bulk-approve { ids }: approves several suggestions; reports per-task results. */
export const POST = withAuth(async (ctx, request: Request) => {
  const { ids } = await parseJson(request, bulkIdsSchema);
  const results = await bulkApprove(ctx, ids);
  return ok({ results, approved: results.filter((r) => r.ok).length });
});
