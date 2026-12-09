import { ok, parseJson, withAuth } from "@/lib/api";
import { getProfile, updateProfile } from "@/lib/services/profile";
import { profileUpdateSchema } from "@/lib/validation/schemas";

export const GET = withAuth(async (ctx) => ok(await getProfile(ctx)));

export const PATCH = withAuth(async (ctx, request: Request) => {
  const patch = await parseJson(request, profileUpdateSchema);
  return ok(await updateProfile(ctx, patch));
});
