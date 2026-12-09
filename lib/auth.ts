import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import type { AuthedContext } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";

/**
 * For Server Components: returns the signed-in user's context or redirects to
 * login. The proxy already guards pages; this is defence in depth.
 */
export async function requireContext(): Promise<AuthedContext & { email: string | null }> {
  // User data is always rendered per request (never baked into a prerendered
  // shell); this also lets the session check and "now" read the clock.
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { supabase, userId, email: (data.claims.email as string | undefined) ?? null };
}
