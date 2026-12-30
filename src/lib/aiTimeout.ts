/** Leave time under the routes' 30s maxDuration to return a JSON error. */
export const AI_TIMEOUT_MS = 25_000;

/** Stops a model call before the platform kills the function with an HTML error page. */
export function aiTimeoutSignal(requestSignal?: AbortSignal | null): AbortSignal {
  const timeout = AbortSignal.timeout(AI_TIMEOUT_MS);
  return requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout;
}
