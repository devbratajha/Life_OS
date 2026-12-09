import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function StatCard({
  label,
  value,
  icon: Icon,
  href,
  tone = "neutral",
  className,
}: {
  className?: string;
  label: string;
  value: number;
  icon: LucideIcon;
  href: string;
  tone?: "neutral" | "danger" | "warn" | "accent" | "ok";
}) {
  const highlight = value > 0 && tone !== "neutral";
  return (
    <Link
      href={href}
      className={cn("group rounded-xl border border-line bg-surface px-4 py-3.5 transition-colors hover:border-line-strong", className)}
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-muted">{label}</span>
        <Icon
          aria-hidden
          className={cn(
            "size-4",
            highlight && tone === "danger" && "text-danger",
            highlight && tone === "warn" && "text-warn",
            highlight && tone === "accent" && "text-accent",
            highlight && tone === "ok" && "text-ok",
            !highlight && "text-faint",
          )}
        />
      </div>
      <p className={cn("mt-1.5 text-2xl font-semibold tabular-nums", highlight && tone === "danger" ? "text-danger" : "text-fg")}>{value}</p>
    </Link>
  );
}
