// Cross-site request forgery guard for route handlers that act on the signed-in person's cookie. (Server actions already get Next's own
// Origin/Host check.) A browser always sends Origin on cross-site POST/PUT/DELETE, so a mismatch means the request came from another site.
// Requests with no Origin and no cookies (curl, cron, mobile apps with bearer tokens) are not the browser CSRF case and pass.
export function sameOrigin(req: { headers: { get(name: string): string | null } }, extraAllowed: string[] = []): boolean {
  const origin = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  if (!origin) return true;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const self = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0]!.trim();
  if (host === self) return true;
  try {
    const app = process.env.APP_URL ? new URL(process.env.APP_URL).host : "";
    if (app && host === app) return true;
  } catch { /* ignore */ }
  return extraAllowed.includes(host);
}
