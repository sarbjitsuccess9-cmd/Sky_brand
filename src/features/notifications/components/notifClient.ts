"use client";

import type { NotificationItem } from "../types";

// Browser helpers for /api/notifications. `sky:notifications` lets the Inbox page tell the bell that read-state changed.
export const CHANGED_EVENT = "sky:notifications";
export type Feed = { items: NotificationItem[]; hasMore: boolean; unread: number; byTopic: Record<string, number> };

export async function fetchCount(): Promise<number | null> {
  try {
    const r = await fetch("/api/notifications?count=1", { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return null;
    return Number(((await r.json()) as { unread: number }).unread) || 0;
  } catch {
    return null;
  }
}
export async function fetchFeed(o: { topic?: string; unread?: boolean; before?: number; limit?: number; noThreads?: boolean } = {}): Promise<Feed | null> {
  const q = new URLSearchParams();
  if (o.topic) q.set("topic", o.topic);
  if (o.unread) q.set("unread", "1");
  if (o.before) q.set("before", String(o.before));
  q.set("limit", String(o.limit ?? 20));
  if (o.noThreads) q.set("threads", "0");
  try {
    const r = await fetch(`/api/notifications?${q}`, { cache: "no-store", credentials: "same-origin" });
    return r.ok ? ((await r.json()) as Feed) : null;
  } catch {
    return null;
  }
}
export async function postRead(body: { ids?: number[]; topic?: string } = {}): Promise<number | null> {
  try {
    const r = await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
    if (!r.ok) return null;
    const j = (await r.json()) as { unread: number };
    window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: { unread: j.unread } }));
    return j.unread;
  } catch {
    return null;
  }
}
