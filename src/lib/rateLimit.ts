import "server-only";
import { headers } from "next/headers";

// Simple in-memory fixed-window limiter (one Node process). Good enough to stop abuse of
// anonymous endpoints such as wizard uploads; swap for Redis if you run several servers.
const buckets = new Map<string, { count: number; resetAt: number }>();

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Returns true when the call is allowed. `key` should include the action name. */
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    return true;
  }
  if (b.count >= max) return false;
  b.count++;
  return true;
}
