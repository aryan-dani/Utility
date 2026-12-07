/**
 * Browser calls for /v1/videos. Home server only.
 * Signed-out GETs use public: true. Mutations send the Firebase token.
 * There is no Vercel fallback.
 */

import { utilityFetch } from "@/lib/utilityServer";

async function hasSession(): Promise<boolean> {
  try {
    const { auth } = await import("@/lib/firebase/auth");
    return Boolean(auth.currentUser);
  } catch {
    return false;
  }
}

export async function videosFetch(
  path: string,
  init: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<Response | null> {
  if (!path.startsWith("/v1/videos")) return null;
  const method = init.method ?? (init.body !== undefined ? "POST" : "GET");
  const timeoutMs = init.timeoutMs ?? (method === "GET" ? 12_000 : 20_000);
  if (method !== "GET") {
    return utilityFetch(path, { method, body: init.body, timeoutMs });
  }
  if (!(await hasSession())) {
    return utilityFetch(path, { method: "GET", timeoutMs, public: true });
  }
  return utilityFetch(path, { method: "GET", timeoutMs });
}
