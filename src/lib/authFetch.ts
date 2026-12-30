"use client";

import { auth } from "@/lib/firebase/auth";
import { requestToken } from "@/lib/firebase/requestToken";

/** Attach a fresh Bearer token when a user is signed in. */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const idToken = await requestToken(user);
    return auth.currentUser === user ? { Authorization: `Bearer ${idToken}` } : {};
  } catch {
    return {};
  }
}

const READ_TIMEOUT_MS = 60_000;

/**
 * fetch() with Firebase ID token attached when signed in.
 * On 401, refreshes the token once and retries.
 * If no user, fetches without an Authorization header.
 * Reads without their own signal time out; writes don't, so a slow commit is
 * never reported as failed and sent again.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init?: RequestInit & { expectedUid?: string },
): Promise<Response> {
  const user = auth.currentUser;
  const { expectedUid, ...requestInit } = init ?? {};
  if (expectedUid && user?.uid !== expectedUid) throw new DOMException("Session changed", "AbortError");
  const headers = new Headers(requestInit.headers);

  if (user) {
    try {
      const idToken = await requestToken(user);
      headers.set("Authorization", `Bearer ${idToken}`);
    } catch {
      // proceed without auth header
    }
  }

  if (auth.currentUser !== user) throw new DOMException("Session changed", "AbortError");
  if (!requestInit.signal && (requestInit.method ?? "GET").toUpperCase() === "GET") {
    requestInit.signal = AbortSignal.timeout(READ_TIMEOUT_MS);
  }
  const res = await fetch(input, { ...requestInit, headers });

  if (res.status === 401 && user && auth.currentUser === user && !init?.signal?.aborted) {
    try {
      const fresh = await requestToken(user, true);
      if (auth.currentUser !== user || init?.signal?.aborted) return res;
      headers.set("Authorization", `Bearer ${fresh}`);
      return fetch(input, { ...requestInit, headers });
    } catch {
      return res;
    }
  }

  return res;
}
