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
      className={cn(
        "group border-line bg-surface hover:border-line-strong rounded-xl border px-4 py-3.5 transition-colors",
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-muted text-[13px]">{label}</span>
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
      <p className={cn("mt-1.5 text-2xl font-semibold tabular-nums", highlight && tone === "danger" ? "text-danger" : "text-fg")}>
        {value}
      </p>
    </Link>
  );
}
