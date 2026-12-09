import { LogOut } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { getProfile } from "@/lib/services/profile";

export async function UserMenu() {
  const ctx = await requireContext();
  const profile = await getProfile(ctx);
  const name = profile.full_name || ctx.email?.split("@")[0] || "You";
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex items-center gap-2.5 px-1.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent" aria-hidden>
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-fg">{name}</p>
        {ctx.email && <p className="truncate text-xs text-faint">{ctx.email}</p>}
      </div>
      <form action="/auth/signout" method="post">
        <button type="submit" className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-fg" aria-label="Sign out" title="Sign out">
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );
}

export function UserMenuSkeleton() {
  return (
    <div className="flex items-center gap-2.5 px-1.5" aria-hidden>
      <span className="size-8 animate-pulse rounded-full bg-subtle" />
      <span className="h-3 w-24 animate-pulse rounded bg-subtle" />
    </div>
  );
}
