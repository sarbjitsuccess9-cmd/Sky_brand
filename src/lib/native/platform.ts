// Client-only helpers for running inside the Capacitor shell (Android/iOS) or as an installed PWA.
// Every helper is safe to call on the plain web: it does nothing (or falls back to the browser API).
//
// The native shell loads the live site (capacitor.config.ts → server.url). Capacitor injects `window.Capacitor` and a proxy for each
// native plugin into that page, so we reach plugins as `Capacitor.Plugins.<Name>` instead of importing @capacitor/* into the web bundle.
// The plugin must still be installed in the native project (`npm i @capacitor/<x> && npx cap sync`) — see docs/MOBILE.md.

type AnyFn = (...a: never[]) => unknown;
export type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: Record<string, Record<string, AnyFn> | undefined>;
};

export const cap = (): CapacitorGlobal | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor);

/** True inside the Android / iOS app (not in a browser, not in an installed PWA). */
export function isNative(): boolean {
  try {
    return Boolean(cap()?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export type Platform = "ios" | "android" | "web";
export function platform(): Platform {
  try {
    const p = cap()?.getPlatform?.();
    if (p === "ios" || p === "android") return p;
  } catch {}
  return "web";
}

/** Installed PWA (Add to Home Screen) — `display-mode: standalone` or iOS `navigator.standalone`. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

/** Running as an "app" in either form → hide web-only chrome, enable pull-to-refresh, etc. */
export const isAppShell = () => isNative() || isStandalone();

export const isIOSBrowser = () =>
  typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent) && !isNative();

/** A native plugin proxy, or null when it is not installed in the app / we are on the web. */
export function plugin<T = Record<string, (...a: unknown[]) => Promise<unknown>>>(name: string): T | null {
  try {
    const c = cap();
    if (!c || !isNative()) return null;
    const p = c.Plugins?.[name];
    return p ? (p as unknown as T) : null;
  } catch {
    return null;
  }
}

type Listener = { remove?: () => void | Promise<void> };
/** Subscribe to a plugin event; returns an unsubscribe function (no-op on the web). */
export function onPlugin(name: string, event: string, cb: (e: never) => void): () => void {
  const p = plugin<{ addListener?: (e: string, cb: (e: never) => void) => Promise<Listener> | Listener }>(name);
  if (!p?.addListener) return () => {};
  let handle: Listener | null = null;
  let dead = false;
  Promise.resolve(p.addListener(event, cb)).then((h) => {
    handle = h;
    if (dead) void h?.remove?.();
  });
  return () => {
    dead = true;
    void handle?.remove?.();
  };
}
