import { NextResponse } from "next/server";
import { can } from "@/features/admin/access";
import { flag } from "@/features/admin/flags";
import { getSession } from "@/lib/session";
import { contextTours } from "@/features/tutorials/queries";

// Context for the "?" help drawer: tutorials that fit the page the visitor is on, plus their own progress.
//   GET /api/tours?path=/engine/pdf            → { here, more }
//   GET /api/tours?path=/engine&slug=engine-start   → also { one } with every step (starting a tour, or ?tour= in the address bar)
//   &preview=1 lets staff with "tutorials" access open drafts.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const path = (url.searchParams.get("path") ?? "/").slice(0, 300);
  const slug = (url.searchParams.get("slug") ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 80) || null;
  const headers = { "Cache-Control": "private, no-store" };
  if (!(await flag("help_drawer", true))) return NextResponse.json({ enabled: false }, { headers });
  const s = await getSession();
  const preview = url.searchParams.get("preview") === "1" && s?.role === "admin" && (await can("tutorials", "view"));
  const data = await contextTours({ path, role: s?.role ?? null, uid: s?.uid ?? null, slug, preview });
  return NextResponse.json({ enabled: true, role: s?.role ?? null, offers: await flag("help_offers", true), ...data }, { headers });
}
