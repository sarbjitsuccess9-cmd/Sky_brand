import type { NextRequest } from "next/server";
import { apiAuth, isRes, json } from "@/features/invoicing/reports/api";
import { parseFilters } from "@/features/invoicing/reports/filters";
import { dashboardCharts, dashboardKpis, outstandingAgeing } from "@/features/invoicing/reports/queries";

export const dynamic = "force-dynamic";

/** GET /api/invoicing/stats — KPIs + chart series + outstanding ageing for the same filters as the bills list. */
export async function GET(req: NextRequest) {
  const c = await apiAuth(req);
  if (isRes(c)) return c;
  const f = parseFilters(new URL(req.url).searchParams);
  const [kpis, charts, ageing] = await Promise.all([dashboardKpis(c.scope, f), dashboardCharts(c.scope, f), outstandingAgeing(c.scope, 50)]);
  return json({ kpis, charts, ageing });
}
