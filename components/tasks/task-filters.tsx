"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Input, Select } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { CATEGORIES, PRIORITIES } from "@/lib/constants";
import { cn } from "@/lib/utils/cn";

const VIEWS = [
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "All" },
  { id: "rejected", label: "Rejected" },
] as const;

export interface FilterValues {
  view: string;
  category?: string;
  priority?: string;
  sort: string;
  q?: string;
}

/** Filter bar whose state lives in the URL, so views are shareable and server-filtered. */
export function TaskFilters({ values }: { values: FilterValues }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(values.q ?? "");

  function update(patch: Partial<FilterValues>) {
    const next = { ...values, ...patch };
    const params = new URLSearchParams();
    if (next.view && next.view !== "active") params.set("view", next.view);
    if (next.category) params.set("category", next.category);
    if (next.priority) params.set("priority", next.priority);
    if (next.sort && next.sort !== "deadline") params.set("sort", next.sort);
    if (next.q) params.set("q", next.q);
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  // Debounced search
  useEffect(() => {
    if (q === (values.q ?? "")) return;
    const t = setTimeout(() => update({ q: q.trim() || undefined }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [q]);

  const filtered = Boolean(values.category || values.priority || values.q);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Task status">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={values.view === v.id}
            onClick={() => update({ view: v.id })}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors",
              values.view === v.id ? "bg-subtle text-fg" : "text-muted hover:text-fg",
            )}
          >
            {v.label}
          </button>
        ))}
        {pending && <Spinner className="text-faint ml-2 size-3.5" />}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative col-span-2 sm:col-span-1">
          <Search className="text-faint pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tasks"
            aria-label="Search tasks"
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Category"
          value={values.category ?? ""}
          onChange={(e) => update({ category: e.target.value || undefined })}
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Select
          aria-label="Priority"
          value={values.priority ?? ""}
          onChange={(e) => update({ priority: e.target.value || undefined })}
        >
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
        <Select
          aria-label="Sort"
          value={values.sort}
          onChange={(e) => update({ sort: e.target.value })}
          className="col-span-2 sm:col-span-1"
        >
          <option value="deadline">Sort: Deadline</option>
          <option value="priority">Sort: Priority</option>
          <option value="created">Sort: Newest</option>
        </Select>
      </div>

      {filtered && (
        <button
          type="button"
          onClick={() => {
            setQ("");
            update({ category: undefined, priority: undefined, q: undefined });
          }}
          className="text-muted hover:text-fg inline-flex items-center gap-1 text-[13px]"
        >
          <X className="size-3.5" aria-hidden /> Clear filters
        </button>
      )}
    </div>
  );
}
