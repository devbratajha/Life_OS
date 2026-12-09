import { requireContext } from "@/lib/auth";

/** Number of AI suggestions awaiting review. */
export async function InboxBadge() {
  const { supabase, userId } = await requireContext();
  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "pending");
  if (!count) return null;
  return (
    <span className="min-w-5 rounded-full bg-accent px-1.5 text-center text-[11px] leading-5 font-semibold text-accent-fg">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> suggestions to review</span>
    </span>
  );
}
