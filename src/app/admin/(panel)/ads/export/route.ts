import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { query } from "@/lib/db";
import { toCsv } from "@/features/keywords/csv";
import { campaignReport, todayStr } from "@/features/ads/queries";

export const dynamic = "force-dynamic";

// CSV exports for advertising (staff with ads → export). kind = campaigns | report | topups | advertisers.
export async function GET(req: NextRequest) {
  await requirePermission("ads", "export");
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind") ?? "campaigns";
  let head: string[] = [];
  let rows: unknown[][] = [];
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (kind === "report") {
    const to = iso.test(sp.get("to") ?? "") ? sp.get("to")! : todayStr();
    const from = iso.test(sp.get("from") ?? "") ? sp.get("from")! : to;
    head = ["campaign_id", "campaign", "advertiser", "place", "status", "price_model", "rate", "views", "clicks_charged", "clicks_not_charged", "spend"];
    rows = (await campaignReport(from, to)).map((r) => [r.id, r.name, r.advertiser, r.slot, r.status, r.model, r.rate, r.imp, r.clk, r.invalid, r.spend]);
  } else if (kind === "topups") {
    head = ["receipt", "advertiser", "amount", "gst_percent", "status", "paid_at"];
    rows = (await query<{ receipt_no: string | null; id: number; name: string; amount: number; gst_percent: number; status: string; paid_at: string | null }>(
      "SELECT t.id, t.receipt_no, a.name, t.amount, t.gst_percent, t.status, t.paid_at FROM sky_ad_topups t JOIN sky_ad_advertisers a ON a.id = t.advertiser_id ORDER BY t.id DESC LIMIT 50000",
    )).map((r) => [r.receipt_no ?? `#${r.id}`, r.name, r.amount, r.gst_percent, r.status, r.paid_at ? String(r.paid_at).slice(0, 19) : ""]);
  } else if (kind === "advertisers") {
    head = ["id", "name", "type", "status", "wallet", "gstin"];
    rows = (await query<{ id: number; name: string; owner_role: string; status: string; balance: number; gstin: string | null }>("SELECT id, name, owner_role, status, balance, gstin FROM sky_ad_advertisers ORDER BY id LIMIT 50000")).map((r) => [r.id, r.name, r.owner_role, r.status, r.balance, r.gstin]);
  } else {
    head = ["id", "name", "advertiser", "place", "status", "price_model", "rate", "budget", "spent", "views", "clicks", "start", "end"];
    rows = (await query<{ id: number; name: string; adv: string; slot_key: string; status: string; price_model: string; rate: number; budget_total: number; spend: number; impressions: number; clicks: number; start_date: string; end_date: string | null }>(
      "SELECT c.id, c.name, a.name AS adv, c.slot_key, c.status, c.price_model, c.rate, c.budget_total, c.spend, c.impressions, c.clicks, c.start_date, c.end_date FROM sky_ad_campaigns c JOIN sky_ad_advertisers a ON a.id = c.advertiser_id ORDER BY c.id DESC LIMIT 50000",
    )).map((r) => [r.id, r.name, r.adv, r.slot_key, r.status, r.price_model, r.rate, r.budget_total, r.spend, r.impressions, r.clicks, String(r.start_date).slice(0, 10), r.end_date ? String(r.end_date).slice(0, 10) : ""]);
  }
  await audit({ action: "ads.export", module: "ads", detail: `${kind}: ${rows.length} rows` });
  return new NextResponse(toCsv(head, rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ads-${kind}-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
