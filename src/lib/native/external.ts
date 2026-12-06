import { isNative, plugin } from "./platform";

// Links that leave Sky Brand (Google, WhatsApp, bank pages, PDFs on other hosts) must open in the system browser,
// otherwise the user is trapped in the app's WebView with no address bar or back button.

/** Hostnames that count as "inside the app". Add your domain(s) via NEXT_PUBLIC_APP_HOSTS (comma separated). */
function internalHosts(): string[] {
  const extra = (process.env.NEXT_PUBLIC_APP_HOSTS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return [location.hostname.toLowerCase(), ...extra];
}

export function isExternalUrl(href: string): boolean {
  try {
    const u = new URL(href, location.href);
    if (!/^https?:$/.test(u.protocol)) return false; // tel:, mailto:, upi:, intent: → let the OS handle them
    return !internalHosts().includes(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function openExternal(url: string): Promise<void> {
  const b = plugin<{ open(o: { url: string }): Promise<void> }>("Browser");
  if (b) {
    try {
      await b.open({ url });
      return;
    } catch {}
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

/** One capture-phase click listener: external http(s) links open in the system browser inside the native app. Returns cleanup. */
export function installExternalLinkHandler(): () => void {
  if (!isNative()) return () => {};
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return;
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || a.hasAttribute("download")) return;
    const href = a.getAttribute("href") || "";
    if (isExternalUrl(href)) {
      e.preventDefault();
      void openExternal(new URL(href, location.href).toString());
    }
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}
