/** sessionStorage key for the route to restore after offline-shell recovery. */
export const OFFLINE_RETURN_KEY = "utility-offline-return";

/**
 * Same-origin path (+ search/hash) safe to hard-navigate after SW recovery.
 * Rejects open redirects and the offline document itself.
 */
export function sanitizeOfflineReturnPath(
  value: string | null | undefined,
  fallback = "/",
): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (/[\x00-\x1f\x7f\\]/.test(trimmed) || trimmed.includes("://")) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "https://utility.local");
    if (
      parsed.origin !== "https://utility.local" ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return fallback;
    }
    if (parsed.pathname === "/~offline") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function rememberOfflineReturnPath(path: string): void {
  try {
    sessionStorage.setItem(
      OFFLINE_RETURN_KEY,
      sanitizeOfflineReturnPath(path),
    );
  } catch {
    /* private mode */
  }
}

export function takeOfflineReturnPath(fallback = "/"): string {
  try {
    const stored = sessionStorage.getItem(OFFLINE_RETURN_KEY);
    sessionStorage.removeItem(OFFLINE_RETURN_KEY);
    return sanitizeOfflineReturnPath(stored, fallback);
  } catch {
    return fallback;
  }
}

/**
 * Prefer an explicit return path, then the current non-offline URL, else home.
 * Used when /~offline recovery runs while the browser reports online.
 */
export function resolveOfflineRecoveryPath(input: {
  stored: string | null | undefined;
  currentPath: string;
  currentSearch?: string;
  currentHash?: string;
}): string {
  const fromStored = sanitizeOfflineReturnPath(input.stored, "");
  if (fromStored) return fromStored;

  const current = sanitizeOfflineReturnPath(
    `${input.currentPath}${input.currentSearch || ""}${input.currentHash || ""}`,
    "",
  );
  if (current) return current;
  return "/";
}
