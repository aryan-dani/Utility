import type { Context } from "hono";
import { checkRateLimit } from "../../lib/rateLimit.js";
import { clientIp, type AppVars } from "./auth.js";

/** Per-(bucket, user, client IP) sliding-window rate guard returning 429 on breach. */
export function rateOr429(
  c: Context<AppVars>,
  bucket: string,
  limit: number,
  windowMs = 60_000,
) {
  const uid = c.get("user").uid;
  const r = checkRateLimit(`${bucket}:${uid}:${clientIp(c)}`, limit, windowMs);
  if (r.ok) return null;
  return c.json({ error: "Rate limit exceeded" }, 429, {
    "Retry-After": String(r.retryAfterSec),
  });
}

/** Anonymous catalog reads, keyed by client IP. */
export function rateIpOr429(
  c: Context,
  bucket: string,
  limit: number,
  windowMs = 60_000,
) {
  const r = checkRateLimit(`${bucket}:ip:${clientIp(c)}`, limit, windowMs);
  if (r.ok) return null;
  return c.json({ error: "Rate limit exceeded" }, 429, {
    "Retry-After": String(r.retryAfterSec),
  });
}
