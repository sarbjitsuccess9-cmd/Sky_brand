// Store sub-domains: https://<store>.skybrand.in → /store/<store>.  Off unless STORE_SUBDOMAINS=1 (needs wildcard DNS *.<domain> pointing at the same site;
// see docs/modules/subdomains.md). Pure helpers, safe in the proxy (no Node-only imports).
export const RESERVED_SUBDOMAINS = new Set(["www", "api", "admin", "engine", "seller", "app", "mail", "smtp", "imap", "ftp", "cpanel", "static", "cdn", "store", "stores", "m", "staging", "dev", "test", "blog", "shop", "support", "status", "assets", "media"]);

export const subdomainsOn = () => process.env.STORE_SUBDOMAINS === "1";

/** The bare site host from APP_URL ("skybrand.in"), without www. */
export function apexHost(): string {
  try { return new URL(process.env.APP_URL || "").hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; }
}

/** "halo-decor.skybrand.in" → "halo-decor"; anything that is not exactly one label in front of the apex → null. */
export function slugFromHost(hostHeader: string | null | undefined): string | null {
  if (!subdomainsOn() || !hostHeader) return null;
  const apex = apexHost();
  const host = hostHeader.split(":")[0]!.toLowerCase();
  if (!apex || !host.endsWith(`.${apex}`)) return null;
  const label = host.slice(0, -(apex.length + 1));
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(label) || RESERVED_SUBDOMAINS.has(label)) return null;
  return label;
}

/** The public address of a store: its own sub-domain when switched on, else /store/<slug> on the main site. */
export function storeAddress(slug: string): string {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  if (!subdomainsOn()) return `${base}/store/${slug}`;
  try { const u = new URL(base); return `${u.protocol}//${slug}.${apexHost()}`; } catch { return `${base}/store/${slug}`; }
}

/** The value kept in user_websites.domain: "<store>.<site host>" (the old placeholder was <store>.sky.brand). */
export const storeHostLabel = (slug: string) => `${slug}.${apexHost() || "skybrand.in"}`;
