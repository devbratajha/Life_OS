"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { CATEGORIES, LIMITS, PRIORITIES } from "@/lib/constants";
import { timeInTz } from "@/lib/dates";
import type { Task } from "@/types/db";

/** Form values are strings (as HTML inputs produce); converted to the API shape on submit. */
const formSchema = z
  .object({
    title: z.string().trim().min(1, "Give the task a title").max(LIMITS.titleMax),
    description: z.string().trim().max(LIMITS.descriptionMax),
    due_date: z.string(),
    due_time: z.string(),
    category: z.enum(CATEGORIES),
    priority: z.enum(PRIORITIES),
    amount: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= 0), "Enter a valid amount"),
    currency: z
      .string()
      .trim()
      .refine((v) => v === "" || /^[A-Za-z]{3}$/.test(v), "3-letter code, e.g. INR"),
  })
  .refine((v) => !v.due_time || v.due_date, { message: "Pick a date for this time", path: ["due_time"] });

type FormValues = z.infer<typeof formSchema>;

export interface TaskPayload {
  title: string;
  description: string | null;
  due_date: string | null;
  due_time: string | null;
  category: (typeof CATEGORIES)[number];
  priority: (typeof PRIORITIES)[number];
  amount: number | null;
  currency: string | null;
}

export function toPayload(v: FormValues): TaskPayload {
  return {
    title: v.title,
    description: v.description || null,
    due_date: v.due_date || null,
    due_time: v.due_date && v.due_time ? v.due_time : null,
    category: v.category,
    priority: v.priority,
    amount: v.amount === "" ? null : Number(v.amount),
    currency: v.amount === "" || v.currency === "" ? null : v.currency.toUpperCase(),
  };
}

function defaults(task: Task | null | undefined, timezone: string): FormValues {
  return {
    title: task?.title ?? "",
    description: task?.description ?? "",
    due_date: task?.due_date ?? "",
    due_time: task?.due_at ? timeInTz(new Date(task.due_at), timezone) : "",
    category: task?.category ?? "Personal",
    priority: task?.priority ?? "Medium",
    amount: task?.amount != null ? String(task.amount) : "",
    currency: task?.currency ?? (task ? "" : "INR"),
  };
}

export function TaskForm({
  task,
  timezone,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
  busy,
}: {
  task?: Task | null;
  timezone: string;
  submitLabel: string;
  onSubmit: (payload: TaskPayload) => void | Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
  busy?: boolean;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: defaults(task, timezone) });

  const id = (name: string) => `task-${task?.id ?? "new"}-${name}`;

  return (
    <form onSubmit={handleSubmit((v) => onSubmit(toPayload(v)))} className="space-y-4" noValidate>
      {task?.deadline_ambiguous && task.deadline_note && (
        <p className="bg-warn-soft text-warn flex gap-2 rounded-lg px-3 py-2 text-[13px]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{task.deadline_note}</span>
        </p>
      )}

      <Field label="Title" htmlFor={id("title")} error={errors.title?.message}>
        <Input id={id("title")} autoFocus aria-invalid={!!errors.title} {...register("title")} />
      </Field>

      <Field label="Notes" htmlFor={id("description")} error={errors.description?.message}>
        <Textarea id={id("description")} rows={2} placeholder="Optional details" {...register("description")} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Due date" htmlFor={id("due_date")}>
          <Input id={id("due_date")} type="date" {...register("due_date")} />
        </Field>
        <Field label="Time (optional)" htmlFor={id("due_time")} error={errors.due_time?.message}>
          <Input id={id("due_time")} type="time" aria-invalid={!!errors.due_time} {...register("due_time")} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Category" htmlFor={id("category")}>
          <Select id={id("category")} {...register("category")}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor={id("priority")}>
          <Select id={id("priority")} {...register("priority")}>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <Field label="Amount (optional)" htmlFor={id("amount")} error={errors.amount?.message}>
          <Input
            id={id("amount")}
            inputMode="decimal"
            placeholder="e.g. 1450"
            aria-invalid={!!errors.amount}
            {...register("amount")}
          />
        </Field>
        <Field label="Currency" htmlFor={id("currency")} error={errors.currency?.message}>
          <Input id={id("currency")} maxLength={3} className="uppercase" {...register("currency")} />
        </Field>
      </div>

      <div className="flex items-center gap-2 pt-2">
        {onDelete && (
          <Button variant="danger" size="icon" onClick={onDelete} aria-label="Delete task" disabled={busy}>
            <Trash2 className="size-4" />
          </Button>
        )}
        <div className="flex-1" />
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
