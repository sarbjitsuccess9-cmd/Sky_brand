import { NextResponse, type NextRequest } from "next/server";
import { listProducts } from "@/features/catalog/queries";

// GET /api/intent/recs?c=3,7 — top products in up to 3 shop categories. The same answer for everybody asking the same question
// (no cookies read, nothing personal), so a CDN may cache it. The browser decides which categories to ask for from its own history.
export const dynamic = "force-dynamic"; // reads searchParams; CDN caching comes from the header below

export async function GET(req: NextRequest) {
  const ids = [...new Set((req.nextUrl.searchParams.get("c") ?? "").split(",").map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0 && n < 1e9))].sort((a, b) => a - b).slice(0, 3);
  if (!ids.length) return NextResponse.json({ products: [] }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  const lists = await Promise.all(ids.map((categoryId) => listProducts({ categoryId, limit: 4 }).catch(() => [])));
  // interleave so every category shows up
  const out = [];
  for (let i = 0; i < 4; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return NextResponse.json({ products: out.slice(0, 6) }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } });
}
