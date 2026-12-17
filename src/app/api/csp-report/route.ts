import { NextResponse, type NextRequest } from "next/server";
import { allow } from "@/lib/rateLimit";
import { ipFromRequest } from "@/lib/clientIp";

// Browsers post Content-Security-Policy violation reports here (report-only policy in next.config.ts). We keep a one-line summary in the
// server log — never the page URL's query string or the script sample, which can contain personal data or tokens. Rate-limited per address.
export const dynamic = "force-dynamic";

const clip = (v: unknown, n = 120) => String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/\?.*$/, "").slice(0, n);

export async function POST(req: NextRequest) {
  if (!allow(`csp:${ipFromRequest(req)}`, 20, 60_000)) return new NextResponse(null, { status: 204 });
  const raw = (await req.text().catch(() => "")).slice(0, 4000);
  try {
    const j = JSON.parse(raw) as Record<string, Record<string, unknown> | undefined>;
    const r = j["csp-report"] ?? (Array.isArray(j) ? (j[0] as { body?: Record<string, unknown> })?.body : undefined) ?? {};
    console.warn(`[csp] ${clip(r["violated-directive"] ?? r["effectiveDirective"], 60)} blocked ${clip(r["blocked-uri"] ?? r["blockedURL"])} on ${clip(r["document-uri"] ?? r["documentURL"])}`);
  } catch {
    /* malformed report: ignore */
  }
  return new NextResponse(null, { status: 204 });
}
