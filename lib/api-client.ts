/**
 * Browser-side helper for calling the LifeOS API. Unwraps the
 * { ok, data } / { ok, error } envelope and throws ApiClientError on failure.
 */

export class ApiClientError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      headers: json !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiClientError("You appear to be offline. Check your connection and try again.", "network", 0);
  }

  let payload: { ok: boolean; data?: T; error?: { code: string; message: string; details?: unknown } } | null = null;
  try {
    payload = await res.json();
  } catch {
    // Non-JSON response (e.g. platform error page)
  }

  if (!res.ok || !payload?.ok) {
    if (res.status === 401 && typeof window !== "undefined") {
      // Full reload on purpose: the session is gone, so drop all client state.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ApiClientError(
      payload?.error?.message ?? "Something went wrong. Please try again.",
      payload?.error?.code ?? "server_error",
      res.status,
      payload?.error?.details,
    );
  }
  return payload.data as T;
}

export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong.";
}
