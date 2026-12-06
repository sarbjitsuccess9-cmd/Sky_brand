import { onPlugin, plugin } from "./platform";

/**
 * Android hardware/gesture back button. Order: close an open sheet/dialog → go back in history → on a top-level screen,
 * press back twice quickly to exit (first press shows a hint via `hint`).
 */
export function installBackButton(opts: { roots: string[]; hint?: (msg: string) => void }): () => void {
  let last = 0;
  return onPlugin("App", "backButton", (() => {
    const dlg = document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]');
    if (dlg) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return;
    }
    const atRoot = opts.roots.includes(location.pathname);
    if (!atRoot && history.length > 1) return history.back();
    if (!atRoot) return void (location.href = "/");
    const now = Date.now();
    if (now - last < 2000) return void plugin<{ exitApp(): void }>("App")?.exitApp();
    last = now;
    opts.hint?.("Press back again to exit");
  }) as never);
}
