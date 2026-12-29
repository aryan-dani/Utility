/**
 * Server-only client for Vercel → home-server /internal/* calls.
 * Sends X-Utility-Key. Never import this into client components.
 */

const TIMEOUT_MS = 4000;

function apiUrl(): string {
  const configured = process.env.UTILITY_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  // Production on Vercel keeps the live API when the env var is unset.
  // Local and preview builds do not call it.
  if (process.env.VERCEL_ENV === "production") {
    return "https://api.utilityos.tech";
  }
  return "";
}

export async function utilityInternalFetch(
  path: string,
  init: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<Response | null> {
  const secret = process.env.UTILITY_API_SECRET;
  const base = apiUrl();
  if (!secret || !base) return null;
  try {
    return await fetch(`${base}${path}`, {
      method: init.method || (init.body !== undefined ? "POST" : "GET"),
      headers: {
        "X-Utility-Key": secret,
        ...(init.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(init.timeoutMs ?? TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return null;
  }
}

export async function triggerServerSync(
  mode: "incremental" | "full" = "incremental",
): Promise<boolean> {
  const res = await utilityInternalFetch("/internal/sync", {
    method: "POST",
    body: { mode },
  });
  return Boolean(res?.ok);
}

export async function purgeServerUser(uid: string, verifiedEmail?: string): Promise<boolean> {
  const res = await utilityInternalFetch("/internal/account-purge", {
    method: "POST",
    body: { uid, verifiedEmail },
    timeoutMs: 12_000,
  });
  if (!res?.ok) return false;
  const result = await res.json().catch(() => null);
  return result?.ok === true;
}
