"use client";

import { Search, Sparkles } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CATEGORIES } from "@/lib/constants";
import { api, errorMessage } from "@/lib/api-client";

export interface SearchValues {
  q: string;
  status: string;
  category?: string;
  from?: string;
  to?: string;
}

export function SearchForm({ values }: { values: SearchValues }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState(values);
  const [asking, setAsking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  /** Natural-language search: AI turns the sentence into filters, the database does the rest. */
  async function ask() {
    if (v.q.trim().length < 2) return;
    setAsking(true);
    setAiError(null);
    try {
      const f = await api<{ q: string; status: string; category: string | null; from: string | null; to: string | null }>(
        "/api/search/interpret",
        { method: "POST", json: { query: v.q } },
      );
      submit(undefined, {
        q: f.q,
        status: f.status,
        category: f.category ?? undefined,
        from: f.from ?? undefined,
        to: f.to ?? undefined,
      });
    } catch (err) {
      setAiError(errorMessage(err));
    } finally {
      setAsking(false);
    }
  }

  function submit(e?: FormEvent, override?: Partial<SearchValues>) {
    e?.preventDefault();
    const next = { ...v, ...override };
    setV(next);
    const p = new URLSearchParams();
    if (next.q.trim()) p.set("q", next.q.trim());
    if (next.status !== "all") p.set("status", next.status);
    if (next.category) p.set("category", next.category);
    if (next.from) p.set("from", next.from);
    if (next.to) p.set("to", next.to);
    startTransition(() => router.replace(`${pathname}?${p.toString()}`));
  }

  return (
    <form onSubmit={submit} className="space-y-3" role="search">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="text-faint pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input
            autoFocus
            value={v.q}
            onChange={(e) => setV({ ...v, q: e.target.value })}
            placeholder="Search, or ask: “finance tasks due this week”"
            aria-label="Search"
            className="h-10 pl-9"
          />
        </div>
        <Button type="submit" loading={pending && !asking} className="h-10">
          Search
        </Button>
        <Button
          variant="secondary"
          loading={asking}
          onClick={ask}
          className="h-10"
          title="Interpret a plain-English request, e.g. “finance tasks due this week”"
        >
          {!asking && <Sparkles className="text-accent size-4" aria-hidden />}
          <span className="hidden sm:inline">Ask AI</span>
          <span className="sr-only sm:hidden">Ask AI</span>
        </Button>
      </div>
      {aiError && <p className="text-danger text-[13px]">{aiError}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select aria-label="Status" value={v.status} onChange={(e) => submit(undefined, { status: e.target.value })}>
          <option value="all">Open & completed</option>
          <option value="open">Open only</option>
          <option value="completed">Completed only</option>
        </Select>
        <Select
          aria-label="Category"
          value={v.category ?? ""}
          onChange={(e) => submit(undefined, { category: e.target.value || undefined })}
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Input
          type="date"
          aria-label="Due from"
          value={v.from ?? ""}
          onChange={(e) => submit(undefined, { from: e.target.value || undefined })}
        />
        <Input
          type="date"
          aria-label="Due until"
          value={v.to ?? ""}
          onChange={(e) => submit(undefined, { to: e.target.value || undefined })}
        />
      </div>
    </form>
  );
}
