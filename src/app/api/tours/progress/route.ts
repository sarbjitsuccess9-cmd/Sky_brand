import { NextResponse } from "next/server";
import { can } from "@/features/admin/access";
import { getSession } from "@/lib/session";
import { sameOrigin } from "@/lib/origin";
import { allow } from "@/lib/rateLimit";
import { ipFromRequest } from "@/lib/clientIp";
import { recordTourEvent } from "@/features/tutorials/progress";

// The browser reports what happened in a tour: { slug, event: start|step|complete|skip|exit|replay|dismiss|view|offer|helpful|unhelpful, step, lang }.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  if (!allow(`tour:${ipFromRequest(req)}`, 120, 60_000)) return NextResponse.json({ ok: false }, { status: 429 });
  let b: { slug?: unknown; event?: unknown; step?: unknown; lang?: unknown; preview?: unknown } = {};
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (typeof b.slug !== "string" || typeof b.event !== "string") return NextResponse.json({ ok: false }, { status: 400 });
  const s = await getSession();
  try {
    const r = await recordTourEvent({
      slug: b.slug.replace(/[^a-z0-9-]/gi, "").slice(0, 80), event: b.event, step: typeof b.step === "number" ? b.step : null, lang: typeof b.lang === "string" ? b.lang : "en",
      role: s?.role ?? null, uid: s?.uid ?? null, preview: b.preview === true && s?.role === "admin" && (await can("tutorials", "view")),
    });
    return NextResponse.json(r);
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
