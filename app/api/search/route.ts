import { ok, parseJson, withAuth } from "@/lib/api";
import { search } from "@/lib/services/search";
import { searchSchema } from "@/lib/validation/schemas";

/** POST /api/search { q, status?, category?, priority?, from?, to? }: database search over tasks and captures. */
export const POST = withAuth(async (ctx, request: Request) => {
  const input = await parseJson(request, searchSchema);
  return ok(await search(ctx, input));
});
