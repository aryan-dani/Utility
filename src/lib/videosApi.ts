/**
 * Browser calls for /v1/videos. Home server only.
 * Signed-out GETs send no token. Mutations send the Firebase token.
 * There is no Vercel fallback.
 *
 * These calls do not use the shared health breaker. A public /health check
 * often takes longer than that probe allows, and the open breaker was
 * returning null for a catalog the API was already serving. Each origin also
 * gets the full read budget. Sharing one budget and cutting the first origin
 * in half was aborting lists that answered a few seconds later.
 */

import { requestToken } from "@/lib/firebase/requestToken";
import { apiOrigins } from "@/lib/utilityServer";

const READ_TIMEOUT_MS = 15_000;
const WRITE_TIMEOUT_MS = 20_000;
const AUTH_WAIT_MS = 2_000;

async function bearer(): Promise<string | null> {
  try {
    const { auth } = await import("@/lib/firebase/auth");
    // currentUser is null until Firebase restores the session. Asking earlier
    // sends a signed-in viewer's list request without their votes and saves.
    await Promise.race([
      auth.authStateReady?.(),
      new Promise((resolve) => setTimeout(resolve, AUTH_WAIT_MS)),
    ]);
    const user = auth.currentUser;
    if (!user) return null;
    const token = await requestToken(user);
    return auth.currentUser === user ? token : null;
  } catch {
    return null;
  }
}

export async function videosFetch(
  path: string,
  init: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<Response | null> {
  if (!path.startsWith("/v1/videos")) return null;
  const method = (init.method ?? (init.body !== undefined ? "POST" : "GET")).toUpperCase();
  const read = method === "GET" || method === "HEAD";
  const timeoutMs = init.timeoutMs ?? (read ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
  const token = await bearer();
  if (!read && !token) return null;

  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  const body = init.body !== undefined ? JSON.stringify(init.body) : undefined;

  let lastResponse: Response | null = null;
  for (const origin of apiOrigins()) {
    try {
      const res = await fetch(`${origin}${path}`, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      if (res.status >= 500 && read) {
        if (lastResponse) void lastResponse.body?.cancel().catch(() => {});
        lastResponse = res;
        continue;
      }
      if (lastResponse) void lastResponse.body?.cancel().catch(() => {});
      return res;
    } catch {
      if (!read) {
        return Response.json({ error: "The server did not confirm this change." }, { status: 503 });
      }
    }
  }
  return lastResponse;
}
