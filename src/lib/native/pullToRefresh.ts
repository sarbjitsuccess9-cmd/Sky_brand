// Pull-to-refresh for the app shell (WebViews and installed PWAs don't have it). Touch only; ignored when the page is scrolled,
// when a scrollable child under the finger can still scroll up, or when the gesture starts on a form field.
// Usage: const stop = attachPullToRefresh({ onRefresh: () => router.refresh() });  (see PullToRefresh component)
export type PullOptions = { onRefresh: () => void | Promise<void>; threshold?: number; onProgress?: (px: number, armed: boolean) => void };

const scrollableAbove = (el: Element | null): boolean => {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight && n.scrollTop > 0) return true;
  }
  return false;
};

export function attachPullToRefresh({ onRefresh, threshold = 72, onProgress }: PullOptions): () => void {
  let startY = 0;
  let pulling = false;
  let busy = false;
  const start = (e: TouchEvent) => {
    const t = e.target as Element | null;
    if (busy || window.scrollY > 0 || e.touches.length !== 1 || t?.closest("input,textarea,select,[contenteditable],[data-no-ptr]") || scrollableAbove(t)) return;
    startY = e.touches[0]!.clientY;
    pulling = true;
  };
  const move = (e: TouchEvent) => {
    if (!pulling) return;
    const dy = e.touches[0]!.clientY - startY;
    if (dy <= 0 || window.scrollY > 0) return void ((pulling = false), onProgress?.(0, false));
    onProgress?.(Math.min(dy * 0.5, threshold * 1.5), dy * 0.5 >= threshold);
  };
  const end = async (e: TouchEvent) => {
    if (!pulling) return;
    pulling = false;
    const dy = (e.changedTouches[0]?.clientY ?? startY) - startY;
    if (dy * 0.5 >= threshold) {
      busy = true;
      onProgress?.(threshold, true);
      try {
        await onRefresh();
      } finally {
        busy = false;
      }
    }
    onProgress?.(0, false);
  };
  document.addEventListener("touchstart", start, { passive: true });
  document.addEventListener("touchmove", move, { passive: true });
  document.addEventListener("touchend", end, { passive: true });
  return () => {
    document.removeEventListener("touchstart", start);
    document.removeEventListener("touchmove", move);
    document.removeEventListener("touchend", end);
  };
}
