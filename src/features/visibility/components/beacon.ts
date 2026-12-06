"use client";
// Batches tracking events and sends them with sendBeacon (falls back to fetch keepalive).
type Ev = { t: "view"; kind: string; id: number; role?: string } | { t: "imp"; hid: number } | { t: "clk"; hid: number };
let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const seen = new Set<string>();

function flush() {
  timer = null;
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue.splice(0, 30) });
  try {
    if (!(navigator.sendBeacon && navigator.sendBeacon("/api/visibility/track", new Blob([body], { type: "application/json" })))) {
      void fetch("/api/visibility/track", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => undefined);
    }
  } catch {
    /* tracking must never break the page */
  }
}

/** Once per page load per event key (clicks always go through). */
export function track(e: Ev, once = true) {
  const key = JSON.stringify(e);
  if (once) {
    if (seen.has(key)) return;
    seen.add(key);
  }
  queue.push(e);
  if (e.t === "clk") return flush();
  timer ??= setTimeout(flush, 1500);
}
