import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { exec, one } from "@/lib/db";

// Fixed-window rate limiter behind a tiny interface.
//   allow()        – synchronous, per-process memory. Used by hot paths (page tracking, ad impressions, polling) where a
//                    database round-trip per call would cost more than it saves.
//   allowShared()  – async. Memory by default (same behaviour as allow). With RATE_LIMIT_STORE=db the counters live in the
//                    sky_rate_limits table (migration 116) so several app copies share one limit. Used by sign-in, sign-up,
//                    reset, OTP and every form/action limit. If the table is unreachable it quietly falls back to memory.

export interface RateStore {
  /** true = the call is allowed (and counted). */
  hit(key: string, max: number, windowMs: number): boolean | Promise<boolean>;
}

const MAX_BUCKETS = 20_000; // hard cap so a flood of unique keys can never grow the heap without bound

class MemoryStore implements RateStore {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  private lastSweep = 0;

  hit(key: string, max: number, windowMs: number): boolean {
    const now = Date.now();
    if (now - this.lastSweep > 60_000 || this.buckets.size > MAX_BUCKETS) this.sweep(now);
    const b = this.buckets.get(key);
    if (!b || b.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (b.count >= max) return false;
    b.count++;
    return true;
  }

  private sweep(now: number) {
    this.lastSweep = now;
    for (const [k, v] of this.buckets) if (v.resetAt <= now) this.buckets.delete(k);
    if (this.buckets.size > MAX_BUCKETS) {
      // still too many live keys: drop the oldest-inserted ones first (Map keeps insertion order)
      let drop = this.buckets.size - Math.floor(MAX_BUCKETS * 0.8);
      for (const k of this.buckets.keys()) { if (drop-- <= 0) break; this.buckets.delete(k); }
    }
  }
}

class DbStore implements RateStore {
  constructor(private fallback: RateStore) {}

  async hit(key: string, max: number, windowMs: number): Promise<boolean> {
    const k = key.length > 190 ? createHash("sha1").update(key).digest("hex") : key;
    const now = Date.now();
    try {
      // One atomic statement: start a fresh window when the old one ended, otherwise count up.
      await exec(
        "INSERT INTO sky_rate_limits (k, hits, reset_at) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE hits = IF(reset_at <= ?, 1, hits + 1), reset_at = IF(reset_at <= ?, ?, reset_at)",
        [k, now + windowMs, now, now, now + windowMs],
      );
      const r = await one<{ hits: number }>("SELECT hits FROM sky_rate_limits WHERE k = ?", [k]);
      if (Math.random() < 0.01) void exec("DELETE FROM sky_rate_limits WHERE reset_at < ? LIMIT 1000", [now - 3_600_000]).catch(() => undefined);
      return Number(r?.hits ?? 1) <= max;
    } catch {
      return this.fallback.hit(key, max, windowMs); // table missing / DB hiccup: never block users because of the limiter
    }
  }
}

const memory = new MemoryStore();
const shared: RateStore = (process.env.RATE_LIMIT_STORE ?? "").toLowerCase() === "db" ? new DbStore(memory) : memory;

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Per-process limiter (synchronous). Returns true when the call is allowed. `key` should include the action name. */
export function allow(key: string, max: number, windowMs: number): boolean {
  return memory.hit(key, max, windowMs);
}

/** Shared limiter: same contract as allow(), but honours RATE_LIMIT_STORE=db so several app copies share one count. */
export async function allowShared(key: string, max: number, windowMs: number): Promise<boolean> {
  return shared.hit(key, max, windowMs);
}
