import "server-only";
import { dbError, type AuthedContext } from "@/lib/api";
import { isValidTimeZone } from "@/lib/dates";
import type { Profile } from "@/types/db";

export async function getProfile({ supabase, userId }: AuthedContext): Promise<Profile> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>();
  if (error) throw dbError(error);
  if (data) return { ...data, timezone: isValidTimeZone(data.timezone) ? data.timezone : "UTC" };
  // The sign-up trigger creates profiles; this fallback only covers legacy users.
  const now = new Date().toISOString();
  return {
    id: userId,
    full_name: null,
    timezone: "UTC",
    reminder_lead_days: 1,
    notify_overdue: true,
    created_at: now,
    updated_at: now,
  };
}

export async function updateProfile({ supabase, userId }: AuthedContext, patch: Partial<Profile>) {
  const { data, error } = await supabase.from("profiles").update(patch).eq("id", userId).select().single<Profile>();
  if (error) throw dbError(error, "Couldn't save your settings.");
  return data;
}
