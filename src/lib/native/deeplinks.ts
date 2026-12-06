import { onPlugin, plugin } from "./platform";

// Deep links: https://<your-domain>/shop/p/12-name (App Links / Universal Links) and skybrand://product/12 (custom scheme) → in-app path.
export const APP_SCHEME = "skybrand";

/** Short custom-scheme aliases → site paths. skybrand://order/SKY123 → /account/orders/SKY123 */
const ALIASES: Record<string, (rest: string[]) => string> = {
  home: () => "/",
  shop: (r) => `/shop${r.length ? "/" + r.join("/") : ""}`,
  product: (r) => `/shop/p/${r.join("/")}`,
  cart: () => "/cart",
  checkout: () => "/checkout",
  orders: () => "/account",
  order: (r) => (r[0] ? `/account/orders/${r[0]}` : "/account"),
  track: (r) => (r[0] ? `/track?code=${encodeURIComponent(r[0])}` : "/track"),
  account: () => "/account",
  engine: (r) => `/engine${r.length ? "/" + r.join("/") : ""}`,
  support: () => "/support",
  learn: (r) => `/learn${r.length ? "/" + r.join("/") : ""}`,
  notifications: () => "/account?tab=notifications",
};

const safePath = (p: string) => (p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") ? p : null);

/**
 * Turn an incoming URL into an in-app path, or null if it is not ours.
 * `hosts` = domains that belong to the app (defaults to the current host).
 */
export function toInAppPath(raw: string, hosts: string[] = typeof location === "undefined" ? [] : [location.hostname]): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol === `${APP_SCHEME}:`) {
      // skybrand://product/12  → host "product", path "/12";  skybrand:///shop → host "", path "/shop"
      const segs = [u.hostname, ...u.pathname.split("/")].filter(Boolean);
      const [head, ...rest] = segs;
      if (!head) return "/";
      const alias = ALIASES[head.toLowerCase()];
      return safePath((alias ? alias(rest) : "/" + segs.join("/")) + u.search + u.hash);
    }
    if (/^https?:$/.test(u.protocol) && hosts.map((h) => h.toLowerCase()).includes(u.hostname.toLowerCase())) return safePath(u.pathname + u.search + u.hash);
  } catch {}
  return null;
}

/** Listen for links opened while the app is running or that launched it. `go` receives an in-app path. Returns cleanup. */
export function installDeepLinks(go: (path: string) => void, hosts?: string[]): () => void {
  const handle = (url?: string) => {
    const p = url ? toInAppPath(url, hosts) : null;
    if (p) go(p);
  };
  const off = onPlugin("App", "appUrlOpen", ((e: { url: string }) => handle(e.url)) as never);
  const app = plugin<{ getLaunchUrl?: () => Promise<{ url?: string } | undefined> }>("App");
  void app?.getLaunchUrl?.().then((r) => handle(r?.url)).catch(() => {});
  return off;
}
