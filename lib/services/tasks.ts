import "server-only";
import { z } from "zod";
import { ApiError, dbError, type AuthedContext } from "@/lib/api";
import { timeInTz, zonedTimeToUtc } from "@/lib/dates";
import { getProfile } from "@/lib/services/profile";
import { findDuplicate } from "@/lib/tasks/duplicates";
import type { createTaskSchema, TaskQuery, updateTaskSchema } from "@/lib/validation/schemas";
import type { PendingTask, Task } from "@/types/db";

type CreateInput = z.infer<typeof createTaskSchema>;
type UpdateInput = z.infer<typeof updateTaskSchema>;

const VIEW_STATUSES: Record<TaskQuery["view"], Task["status"][]> = {
  active: ["approved"],
  completed: ["completed"],
  pending: ["pending"],
  rejected: ["rejected"],
  all: ["approved", "completed", "pending"],
};

/** Strip characters with meaning in PostgREST filter syntax / LIKE patterns. */
function sanitizeSearch(q: string) {
  return q
    .replace(/[,()"'\\%_*]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function listTasks({ supabase, userId }: AuthedContext, query: TaskQuery) {
  let req = supabase.from("tasks").select("*", { count: "exact" }).eq("user_id", userId).in("status", VIEW_STATUSES[query.view]);

  if (query.category) req = req.eq("category", query.category);
  if (query.priority) req = req.eq("priority", query.priority);
  if (query.from) req = req.gte("due_date", query.from);
  if (query.to) req = req.lte("due_date", query.to);
  if (query.q) {
    const q = sanitizeSearch(query.q);
    if (q) req = req.or(`title.ilike.%${q}%,description.ilike.%${q}%,category.ilike.%${q}%`);
  }

  if (query.sort === "priority") {
    req = req.order("priority_rank").order("due_date", { nullsFirst: false }).order("due_at", { nullsFirst: false });
  } else if (query.sort === "created") {
    req = req.order("created_at", { ascending: false });
  } else if (query.view === "completed") {
    req = req.order("completed_at", { ascending: false });
  } else {
    req = req.order("due_date", { nullsFirst: false }).order("due_at", { nullsFirst: false }).order("priority_rank");
  }

  const { data, error, count } = await req
    .order("id")
    .range(query.offset, query.offset + query.limit - 1)
    .returns<Task[]>();
  if (error) throw dbError(error);
  return { tasks: data ?? [], total: count ?? 0 };
}

export async function getTask({ supabase, userId }: AuthedContext, id: string) {
  const { data, error } = await supabase.from("tasks").select("*").eq("id", id).eq("user_id", userId).maybeSingle<Task>();
  if (error) throw dbError(error);
  if (!data) throw new ApiError("not_found", "Task not found.");
  return data;
}

/** Converts user-entered date/time (in their timezone) into the stored deadline columns. */
async function deadlineColumns(ctx: AuthedContext, dueDate: string | null, dueTime: string | null) {
  if (!dueDate) return { due_date: null, due_at: null };
  if (!dueTime) return { due_date: dueDate, due_at: null };
  const { timezone } = await getProfile(ctx);
  return { due_date: dueDate, due_at: zonedTimeToUtc(dueDate, dueTime, timezone).toISOString() };
}

/** Manually created tasks skip the review queue: the user wrote them. */
export async function createTask(ctx: AuthedContext, input: CreateInput) {
  const deadline = await deadlineColumns(ctx, input.due_date, input.due_time);
  const { data, error } = await ctx.supabase
    .from("tasks")
    .insert({
      user_id: ctx.userId,
      title: input.title,
      description: input.description || null,
      ...deadline,
      category: input.category,
      priority: input.priority,
      amount: input.amount,
      currency: input.amount === null ? null : input.currency,
      status: "approved",
      source_type: "manual",
    })
    .select()
    .single<Task>();
  if (error) throw dbError(error, "Couldn't create the task.");
  return data;
}

function editableColumns(input: UpdateInput) {
  const row: Record<string, unknown> = {};
  for (const key of ["title", "category", "priority", "amount", "currency"] as const) {
    if (input[key] !== undefined) row[key] = input[key];
  }
  if (input.description !== undefined) row.description = input.description || null;
  if (input.amount === null) row.currency = null;
  return row;
}

export async function updateTask(ctx: AuthedContext, id: string, input: UpdateInput) {
  const current = await getTask(ctx, id);
  if (current.status === "rejected") throw new ApiError("conflict", "Restore this task before editing it.");

  const row = editableColumns(input);

  if (input.due_date !== undefined || input.due_time !== undefined) {
    const date = input.due_date !== undefined ? input.due_date : current.due_date;
    let time = input.due_time !== undefined ? input.due_time : null;
    if (input.due_time === undefined && current.due_at) {
      // Only the date changed: keep the existing time of day.
      time = timeInTz(new Date(current.due_at), (await getProfile(ctx)).timezone);
    }
    Object.assign(row, await deadlineColumns(ctx, date, time));
    // The user has now confirmed the deadline themselves.
    row.deadline_ambiguous = false;
    row.deadline_note = null;
  }

  if (input.status && input.status !== current.status) {
    const allowed =
      (current.status === "approved" && input.status === "completed") ||
      (current.status === "completed" && input.status === "approved");
    if (!allowed) {
      throw new ApiError(
        "conflict",
        current.status === "pending" ? "Approve this task before completing it." : "That status change isn't allowed.",
      );
    }
    row.status = input.status;
  }

  if (Object.keys(row).length === 0) return current;

  const { data, error } = await ctx.supabase
    .from("tasks")
    .update(row)
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .select()
    .single<Task>();
  if (error) throw dbError(error, "Couldn't update the task.");
  return data;
}

/**
 * Approves a pending task, optionally applying edits first.
 * Idempotent: approving an already-approved (or completed) task returns it unchanged.
 */
export async function approveTask(ctx: AuthedContext, id: string, edits?: UpdateInput) {
  const current = await getTask(ctx, id);
  if (current.status === "approved" || current.status === "completed") {
    return { task: current, alreadyApproved: true };
  }
  if (current.status === "rejected") throw new ApiError("conflict", "This task was rejected. Restore it first.");

  if (edits && Object.keys(edits).length > 0) {
    // Status changes are not allowed here; approval itself happens below.
    const fields = { ...edits, status: undefined };
    if (Object.values(fields).some((v) => v !== undefined)) await updateTask(ctx, id, fields);
  }

  const { data, error } = await ctx.supabase
    .from("tasks")
    .update({ status: "approved" })
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .eq("status", "pending") // guards against concurrent approve/reject
    .select()
    .maybeSingle<Task>();
  if (error) throw dbError(error, "Couldn't approve the task.");
  if (!data) {
    const latest = await getTask(ctx, id);
    if (latest.status === "approved") return { task: latest, alreadyApproved: true };
    throw new ApiError("conflict", "This task was changed elsewhere. Refresh and try again.");
  }
  return { task: data, alreadyApproved: false };
}

/** Rejects a pending task. Rejected tasks are kept for traceability. Idempotent. */
export async function rejectTask(ctx: AuthedContext, id: string) {
  const current = await getTask(ctx, id);
  if (current.status === "rejected") return { task: current, alreadyRejected: true };
  if (current.status !== "pending") throw new ApiError("conflict", "Only suggestions awaiting review can be rejected.");

  const { data, error } = await ctx.supabase
    .from("tasks")
    .update({ status: "rejected" })
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .eq("status", "pending")
    .select()
    .maybeSingle<Task>();
  if (error) throw dbError(error, "Couldn't reject the task.");
  if (!data) throw new ApiError("conflict", "This task was changed elsewhere. Refresh and try again.");
  return { task: data, alreadyRejected: false };
}

/** Moves a rejected suggestion back to the review queue. */
export async function restoreTask(ctx: AuthedContext, id: string) {
  const current = await getTask(ctx, id);
  if (current.status !== "rejected") return current;
  const { data, error } = await ctx.supabase
    .from("tasks")
    .update({ status: "pending" })
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .select()
    .single<Task>();
  if (error) throw dbError(error);
  return data;
}

export async function deleteTask(ctx: AuthedContext, id: string) {
  await getTask(ctx, id);
  const { error } = await ctx.supabase.from("tasks").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) throw dbError(error, "Couldn't delete the task.");
}

export async function bulkApprove(ctx: AuthedContext, ids: string[]) {
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of ids) {
    try {
      await approveTask(ctx, id);
      results.push({ id, ok: true });
    } catch (err) {
      results.push({ id, ok: false, error: err instanceof ApiError ? err.message : "Failed" });
    }
  }
  return results;
}

/** Review queue: pending suggestions with their source and any likely duplicate. */
export async function getReviewQueue({ supabase, userId }: AuthedContext) {
  const [pending, existing] = await Promise.all([
    supabase
      .from("tasks")
      .select("*, capture:captures(id, source_type, raw_text, storage_path, created_at)")
      .eq("user_id", userId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .order("extraction_index")
      .limit(100)
      .returns<PendingTask[]>(),
    supabase
      .from("tasks")
      .select("id, title, due_date")
      .eq("user_id", userId)
      .in("status", ["approved", "completed"])
      .order("updated_at", { ascending: false })
      .limit(500)
      .returns<Pick<Task, "id" | "title" | "due_date">[]>(),
  ]);
  if (pending.error) throw dbError(pending.error);
  if (existing.error) throw dbError(existing.error);

  return (pending.data ?? []).map((t) => ({
    ...t,
    duplicateOf: findDuplicate(t, existing.data ?? []),
  }));
}

export type ReviewItem = Awaited<ReturnType<typeof getReviewQueue>>[number];

export async function getDashboardTasks({ supabase, userId }: AuthedContext) {
  const twoWeeksAgo = new Date(Date.now() - 15 * 86_400_000).toISOString();
  const [open, completed, pending, recent, recentlyCompleted] = await Promise.all([
    supabase.from("tasks").select("*").eq("user_id", userId).eq("status", "approved").limit(1000).returns<Task[]>(),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "completed"),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "pending"),
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["approved", "completed"])
      .order("updated_at", { ascending: false })
      .limit(6)
      .returns<Task[]>(),
    supabase
      .from("tasks")
      .select("completed_at")
      .eq("user_id", userId)
      .eq("status", "completed")
      .gte("completed_at", twoWeeksAgo)
      .limit(2000)
      .returns<Pick<Task, "completed_at">[]>(),
  ]);
  for (const r of [open, completed, pending, recent, recentlyCompleted]) if (r.error) throw dbError(r.error);
  return {
    open: open.data ?? [],
    completedCount: completed.count ?? 0,
    pendingCount: pending.count ?? 0,
    recent: recent.data ?? [],
    recentlyCompleted: recentlyCompleted.data ?? [],
  };
}

export async function getTasksInRange({ supabase, userId }: AuthedContext, from: string, to: string) {
  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", userId)
    .in("status", ["approved", "completed"])
    .gte("due_date", from)
    .lte("due_date", to)
    .order("due_date")
    .order("due_at", { nullsFirst: false })
    .order("priority_rank")
    .returns<Task[]>();
  if (error) throw dbError(error);
  return data ?? [];
}
