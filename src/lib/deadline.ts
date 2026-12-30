import { NextResponse } from "next/server";

/** Above the slow end of the measured function time, well under the route limits. */
export const FIRESTORE_READ_TIMEOUT_MS = 8_000;
export const FIRESTORE_WRITE_TIMEOUT_MS = 8_000;
export const TOKEN_CHECK_TIMEOUT_MS = 5_000;

export class DeadlineError extends Error {
  readonly retryable = true;

  constructor(
    readonly operation: string,
    readonly timeoutMs: number,
  ) {
    super(`${operation} timed out after ${timeoutMs}ms`);
    this.name = "DeadlineError";
  }
}

export function isDeadlineError(error: unknown): error is DeadlineError {
  return error instanceof DeadlineError;
}

/**
 * Stops waiting after timeoutMs. The underlying call is not cancelled and is
 * not started again: a write may still commit after this rejects.
 */
export function withDeadline<T>(
  work: Promise<T>,
  timeoutMs: number,
  operation: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DeadlineError(operation, timeoutMs)), timeoutMs);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/** 503 so a timeout is not mistaken for a signed-out or forbidden response. */
export function deadlineResponse(error: unknown): NextResponse | null {
  if (!isDeadlineError(error)) return null;
  const write = error.operation === "write";
  const token = error.operation === "token";
  return NextResponse.json(
    {
      error: write
        ? "The save timed out. It may have gone through, so check before trying again."
        : token
          ? "The sign-in check timed out. Try again."
          : "The request timed out. Try again.",
      retryable: !write,
    },
    {
      status: 503,
      headers: { "Retry-After": "2", "Cache-Control": "no-store" },
    },
  );
}
