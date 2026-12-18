import { SlowLoadHook } from "./SlowLoadHook";

/** Instant placeholder shown inside a panel while its page data loads. The sidebar/header (layout) are already on screen, so the user sees
 *  the shell first and the content streams in right after. Pure CSS, no JavaScript. */
export function PanelSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-6 py-2">
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-lg bg-line/70" />
        <div className="h-4 w-80 max-w-full rounded bg-line/50" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-line/50" />
        ))}
      </div>
      <div className="space-y-3 rounded-2xl border border-line p-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 rounded-lg bg-line/40" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
      <SlowLoadHook /> {/* after 20 s of waiting, the full-screen "Loading" animation opens */}
    </div>
  );
}
