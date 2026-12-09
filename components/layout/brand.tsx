import { cn } from "@/lib/utils/cn";

/** LifeOS mark: a rounded tile with a stacked "inbox → done" glyph. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path d="M9 11.5h9" stroke="var(--accent-fg)" strokeWidth="2.4" strokeLinecap="round" opacity=".55" />
      <path d="M9 16.5h6" stroke="var(--accent-fg)" strokeWidth="2.4" strokeLinecap="round" opacity=".55" />
      <path
        d="m15.5 21 3 3 5.5-7"
        fill="none"
        stroke="var(--accent-fg)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-fg text-[15px] font-semibold tracking-tight">LifeOS</span>
    </span>
  );
}
