import "server-only";
import { query, one } from "@/lib/db";
import { istNow } from "./calc";
import type { Offer } from "./types";

/* Reads for the Round 12 models: campaigns (donations) and auctions / tenders. Safe before migration 210 (they return empty). */

export type CampaignStats = { goal: number; pledged: number; received: number; supporters: number; recent: { name: string; amount: number; message: string | null; at: string }[]; ended: boolean; daysLeft: number | null };
export async function campaignStats(offer: Offer): Promise<CampaignStats> {
  const rows = await query<{ name: string; amount: number; status: string; details: string | null; created_at: string }>(
    "SELECT name, amount, status, details, created_at FROM sky_bookings WHERE offer_id = ? AND kind = 'campaign' AND status IN ('requested','confirmed','completed') ORDER BY id DESC LIMIT 500", [offer.id]).catch(() => []);
  let pledged = 0, received = 0;
  const recent: CampaignStats["recent"] = [];
  for (const r of rows) {
    const a = Number(r.amount ?? 0); pledged += a;
    if (r.status !== "requested") received += a;
    let d: { anonymous?: boolean; message?: string } = {};
    try { d = r.details ? JSON.parse(r.details) : {}; } catch { /* ignore */ }
    if (recent.length < 6) recent.push({ name: d.anonymous ? "Someone kind" : r.name.split(" ")[0]!, amount: a, message: d.message?.slice(0, 160) || null, at: r.created_at });
  }
  const end = offer.data.ends_on;
  const today = istNow().slice(0, 10);
  const ended = !!end && end < today;
  const daysLeft = end && !ended ? Math.max(0, Math.round((Date.parse(end + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000)) : null;
  return { goal: Number(offer.data.goal ?? 0), pledged, received, supporters: rows.length, recent, ended, daysLeft };
}

export type Bid = { id: number; name: string; phone: string; email: string | null; amount: number; note: string | null; status: string; created_at: string };
export async function listBids(uid: number, offerId: number): Promise<Bid[]> {
  return query<Bid>("SELECT id, name, phone, email, amount, note, status, created_at FROM sky_bids WHERE offer_id = ? AND eb_vendor_id = ? ORDER BY amount DESC, id ASC LIMIT 300", [offerId, uid]).catch(() => []);
}
/** What the public may see: never phones. Sealed tenders show only how many bids came in. */
export type AuctionView = { count: number; top: number | null; minNext: number; ended: boolean; endsAt: string | null; sealed: boolean; recent: { who: string; amount: number; at: string }[] };
export const mask = (n: string) => { const t = n.trim(); return t.length <= 2 ? `${t[0] ?? "?"}*` : `${t[0]}${"*".repeat(Math.min(4, t.length - 2))}${t.slice(-1)}`; };
export async function auctionView(offer: Offer): Promise<AuctionView> {
  const d = offer.data, sealed = !!d.tender && !d.show_bids;
  const s = await one<{ n: number; top: number | null }>("SELECT COUNT(*) AS n, MAX(amount) AS top FROM sky_bids WHERE offer_id = ? AND status <> 'void'", [offer.id]).catch(() => null);
  const count = Number(s?.n ?? 0), top = s?.top != null ? Number(s.top) : null;
  const start = Number(offer.price_from ?? 0), step = Math.max(1, Number(d.step ?? 1));
  const tender = !!d.tender;
  const minNext = tender ? start : top == null ? start : top + step;
  const recent = sealed ? [] : (await query<{ name: string; amount: number; created_at: string }>("SELECT name, amount, created_at FROM sky_bids WHERE offer_id = ? AND status <> 'void' ORDER BY amount DESC, id ASC LIMIT 5", [offer.id]).catch(() => [])).map((r) => ({ who: mask(r.name), amount: Number(r.amount), at: r.created_at }));
  const ended = !!d.closed || (!!d.ends_at && d.ends_at.replace("T", " ") <= istNow());
  return { count, top: sealed ? null : top, minNext, ended, endsAt: d.ends_at ?? null, sealed, recent };
}
