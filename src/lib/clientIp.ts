// Who is calling? Pure helper (no server-only import) so the proxy, route handlers and server actions all read the address the same way.
//
// Behind a reverse proxy the first X-Forwarded-For entry is whatever the *client* sent, so on its own it can be spoofed to dodge
// rate limits and IP rules. Tell the app how many trusted proxies sit in front of it:
//   TRUSTED_IP_HEADER=cf-connecting-ip   (Cloudflare) — or x-real-ip when your proxy sets it itself
//   TRUSTED_PROXY_HOPS=1                 number of proxies that append to X-Forwarded-For; the address that many entries from the right is used
// With neither set the old behaviour is kept (first entry), which is only safe when the edge overwrites the header.

type Get = (name: string) => string | null | undefined;

export function ipFromHeaders(get: Get): string {
  const trusted = (process.env.TRUSTED_IP_HEADER ?? "").trim().toLowerCase();
  if (trusted) {
    const v = (get(trusted) ?? "").split(",")[0]?.trim();
    if (v) return v.slice(0, 45);
  }
  const xff = (get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const hops = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "", 10);
  if (xff.length && Number.isFinite(hops) && hops > 0) return (xff[Math.max(0, xff.length - hops)] ?? xff[0]!).slice(0, 45);
  return (xff[0] || get("x-real-ip")?.trim() || "unknown").slice(0, 45);
}

export const ipFromRequest = (req: { headers: { get(name: string): string | null } }) => ipFromHeaders((n) => req.headers.get(n));
