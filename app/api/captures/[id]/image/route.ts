import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { signedImageUrl } from "@/lib/services/captures";
import { uuidSchema } from "@/lib/validation/schemas";

/** GET /api/captures/:id/image: redirects to a short-lived signed URL for the private image. */
export const GET = withAuth(async (ctx, _req: Request, { params }: RouteContext<"/api/captures/[id]/image">) => {
  const id = uuidSchema.parse((await params).id);
  const url = await signedImageUrl(ctx, id);
  return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
});
