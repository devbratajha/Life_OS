import "server-only";
import { dbError, type AuthedContext } from "@/lib/api";
import { listTasks } from "@/lib/services/tasks";
import type { SearchInput } from "@/lib/validation/schemas";
import type { Capture } from "@/types/db";

const VIEW = { open: "active", completed: "completed", all: "all" } as const;

/**
 * Database-backed search across tasks (title, description, category, filters)
 * and the original captured text. No AI call is needed for this.
 */
export async function search(ctx: AuthedContext, input: SearchInput) {
  const hasQuery = input.q.trim().length > 0;
  const [tasks, captures] = await Promise.all([
    listTasks(ctx, {
      view: VIEW[input.status],
      q: input.q || undefined,
      category: input.category,
      priority: input.priority,
      from: input.from,
      to: input.to,
      sort: "deadline",
      limit: 100,
      offset: 0,
    }),
    hasQuery && !input.category && !input.priority && !input.from && !input.to
      ? searchCaptures(ctx, input.q)
      : Promise.resolve([] as Capture[]),
  ]);
  return { tasks: tasks.tasks, totalTasks: tasks.total, captures };
}

async function searchCaptures({ supabase, userId }: AuthedContext, q: string) {
  const term = q
    .replace(/[,()"'\\%_*]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!term) return [];
  const { data, error } = await supabase
    .from("captures")
    .select("*")
    .eq("user_id", userId)
    .ilike("raw_text", `%${term}%`)
    .order("created_at", { ascending: false })
    .limit(20)
    .returns<Capture[]>();
  if (error) throw dbError(error);
  return data ?? [];
}
