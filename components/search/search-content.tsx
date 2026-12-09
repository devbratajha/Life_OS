import { FileText, SearchX } from "lucide-react";
import { SearchForm } from "@/components/search/search-form";
import { TaskContextProvider } from "@/components/tasks/task-context";
import { TaskList } from "@/components/tasks/task-list";
import { SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireContext } from "@/lib/auth";
import { getProfile } from "@/lib/services/profile";
import { search } from "@/lib/services/search";
import { timeAgo } from "@/lib/utils/time";
import { searchSchema } from "@/lib/validation/schemas";

export async function SearchContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const parsed = searchSchema.safeParse(flat);
  const input = parsed.success ? parsed.data : searchSchema.parse({});
  const active = Boolean(input.q || input.category || input.from || input.to || input.status !== "all");

  const ctx = await requireContext();
  const profile = await getProfile(ctx);
  const results = active ? await search(ctx, input) : null;
  const now = new Date();

  return (
    <TaskContextProvider timezone={profile.timezone} now={now.toISOString()}>
      <SearchForm values={{ q: input.q, status: input.status, category: input.category, from: input.from, to: input.to }} />

      {!results ? (
        <p className="text-faint mt-8 text-[13px]">Search by title, notes or category, or filter by status and due date.</p>
      ) : results.tasks.length === 0 && results.captures.length === 0 ? (
        <EmptyState className="mt-8" icon={SearchX} title="No results" description="Try other words or widen the filters." />
      ) : (
        <div className="mt-8 space-y-10">
          {results.tasks.length > 0 && (
            <section>
              <SectionHeader title={`Tasks · ${results.totalTasks}`} />
              <TaskList tasks={results.tasks} />
            </section>
          )}
          {results.captures.length > 0 && (
            <section>
              <SectionHeader
                title={`Captured notes · ${results.captures.length}`}
                description="Original text you sent to LifeOS."
              />
              <ul className="divide-line border-line bg-surface divide-y rounded-xl border">
                {results.captures.map((c) => (
                  <li key={c.id} className="flex gap-3 px-4 py-3">
                    <FileText className="text-faint mt-0.5 size-4 shrink-0" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-fg line-clamp-2 text-sm">{c.raw_text}</p>
                      <p className="text-faint mt-0.5 text-xs">{timeAgo(c.created_at, now)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </TaskContextProvider>
  );
}
