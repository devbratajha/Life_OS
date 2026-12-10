import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getUserId, type ServerSupabase } from "@/lib/supabase/server";

/**
 * Every API route answers with the same envelope:
 *   { ok: true, data }                      on success
 *   { ok: false, error: { code, message } } on failure
 */

export type ErrorCode =
  | "unauthorized"
  | "invalid_input"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "payload_too_large"
  | "unsupported_media_type"
  | "ai_unavailable"
  | "ai_invalid_output"
  | "ai_not_configured"
  | "server_error";

const STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  invalid_input: 400,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  payload_too_large: 413,
  unsupported_media_type: 415,
  ai_unavailable: 503,
  ai_invalid_output: 502,
  ai_not_configured: 503,
  server_error: 500,
};

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(code: ErrorCode, message: string, details?: unknown) {
  return NextResponse.json({ ok: false, error: { code, message, ...(details ? { details } : {}) } }, { status: STATUS[code] });
}

export interface AuthedContext {
  supabase: ServerSupabase;
  userId: string;
}

/**
 * Wraps a route handler: authenticates the user and converts thrown errors
 * into safe JSON responses (no stack traces or internals leak to clients).
 */
export function withAuth<Args extends unknown[]>(handler: (ctx: AuthedContext, ...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      const supabase = await createClient();
      const userId = await getUserId(supabase);
      if (!userId) return fail("unauthorized", "Your session has expired. Please sign in again.");
      return await handler({ supabase, userId }, ...args);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown) {
  if (err instanceof ApiError) return fail(err.code, err.message, err.details);
  if (err instanceof z.ZodError) return fail("invalid_input", "Some fields are invalid.", flattenZod(err));
  console.error("[api] unexpected error:", err instanceof Error ? err.message : "unknown");
  return fail("server_error", "Something went wrong. Please try again.");
}

export function flattenZod(err: z.ZodError) {
  return err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

export async function parseJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError("invalid_input", "Request body must be valid JSON.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError("invalid_input", parsed.error.issues[0]?.message ?? "Invalid input.", flattenZod(parsed.error));
  }
  return parsed.data;
}

/** Converts a Supabase/PostgREST error into an ApiError without exposing SQL details. */
export function dbError(error: { code?: string; message?: string } | null, fallback = "Database error."): ApiError {
  if (error?.code === "22023") {
    return new ApiError("invalid_input", error.message?.split("\n")[0] ?? fallback);
  }
  if (error?.code === "23514") {
    // CHECK constraint / tasks_guard trigger / invalid timezone
    return new ApiError("conflict", error.message?.split("\n")[0] ?? fallback);
  }
  if (error?.code === "PGRST116") return new ApiError("not_found", "Not found.");
  console.error("[db]", error?.code, error?.message);
  return new ApiError("server_error", fallback);
}
