import type { AdminUser } from "./types";

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "An unknown error occurred.";
}

export function formatWhen(value: string | undefined): string {
  if (!value) return "Never";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleString();
}

export function isActiveWithin(usr: AdminUser, days: number): boolean {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const stamps = [usr.lastActive, usr.lastOpenedAt]
    .filter(Boolean)
    .map((s) => new Date(s).getTime())
    .filter((t) => !Number.isNaN(t));
  if (stamps.length === 0) return false;
  return Math.max(...stamps) >= cutoff;
}
