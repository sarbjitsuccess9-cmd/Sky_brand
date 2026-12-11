import "server-only";
import { exec, one, query, transaction } from "@/lib/db";
import { notify, notifyStaff, notifyTemplate } from "@/features/notifications/notify";
import { emitEvent } from "@/features/automation/emit";
import { getAdSettings } from "./settings";
import type { AdvertiserRow } from "./types";

// Wallet + advertiser plumbing shared by the admin, the advertiser portal, the payment handler and the serving engine.

export type Owner = { role: string; id: number };
/** Today's date (YYYY-MM-DD) in the server's own timezone — the same day MySQL's CURDATE() reports. */
export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const MEMBER_ROLES = ["entrepreneur", "vendor", "retailer", "pro", "customer", "network", "franchise"];

const COLS = "id, ref_key, owner_role, owner_id, name, contact_name, contact_email, contact_phone, gstin, status, trusted, balance, notes, created_at";
const norm = (a: AdvertiserRow): AdvertiserRow => ({ ...a, balance: Number(a.balance), trusted: Number(a.trusted), owner_id: Number(a.owner_id) });

export async function getAdvertiser(id: number): Promise<AdvertiserRow | null> {
  const a = await one<AdvertiserRow>(`SELECT ${COLS} FROM sky_ad_advertisers WHERE id = ?`, [id]);
  return a ? norm(a) : null;
}
export async function getAdvertiserByOwner(o: Owner): Promise<AdvertiserRow | null> {
  const a = await one<AdvertiserRow>(`SELECT ${COLS} FROM sky_ad_advertisers WHERE ref_key = ?`, [`${o.role}:${o.id}`]);
  return a ? norm(a) : null;
}

async function ownerProfile(o: Owner): Promise<{ name: string; email: string | null; phone: string | null }> {
  if (o.role === "entrepreneur") {
    const r = await one<{ business_name: string | null; name: string | null; email: string | null; mobile: string | null }>("SELECT business_name, name, email, mobile FROM eb_vendor_list WHERE id = ?", [o.id]).catch(() => null);
    return { name: r?.business_name || r?.name || `Business #${o.id}`, email: r?.email ?? null, phone: r?.mobile ?? null };
  }
  if (o.role === "vendor") {
    const r = await one<{ shop_name: string | null; shop_owner: string | null; email: string | null; contact: string | null }>("SELECT shop_name, shop_owner, email, contact FROM vendor_list WHERE id = ?", [o.id]).catch(() => null);
    return { name: r?.shop_name || r?.shop_owner || `Seller #${o.id}`, email: r?.email ?? null, phone: r?.contact ?? null };
  }
  if (o.role === "retailer") {
    const r = await one<{ company_name: string | null; name: string | null; email: string | null; mobile: string | null }>("SELECT company_name, name, email, mobile FROM b_vendor_list WHERE id = ?", [o.id]).catch(() => null);
    return { name: r?.company_name || r?.name || `Seller #${o.id}`, email: r?.email ?? null, phone: r?.mobile ?? null };
  }
  return { name: `${o.role} #${o.id}`, email: null, phone: null };
}

/** The member's advertiser account — created on first use. */
export async function ensureAdvertiser(o: Owner): Promise<AdvertiserRow> {
  const have = await getAdvertiserByOwner(o);
  if (have) return have;
  const p = await ownerProfile(o);
  await exec("INSERT IGNORE INTO sky_ad_advertisers (ref_key, owner_role, owner_id, name, contact_email, contact_phone) VALUES (?, ?, ?, ?, ?, ?)", [`${o.role}:${o.id}`, o.role, o.id, p.name.slice(0, 160), p.email?.slice(0, 160) ?? null, p.phone?.slice(0, 30) ?? null]);
  return (await getAdvertiserByOwner(o))!;
}

/** Notify an advertiser through the shared inbox (outside businesses have no inbox — staff talk to them directly). */
export async function tellAdvertiser(a: Pick<AdvertiserRow, "owner_role" | "owner_id">, key: string, vars: Record<string, string | number>, extra: { dedupe?: string; link?: string } = {}) {
  if (!MEMBER_ROLES.includes(a.owner_role) || !a.owner_id) return;
  await notifyTemplate(key, { role: a.owner_role, id: a.owner_id }, vars, extra);
}
export async function tellStaff(title: string, body: string, link: string, dedupe?: string) {
  await notifyStaff({ topic: "general", title, body, link, dedupe, kind: "ads" });
}
export { notify, emitEvent };

/** Where the advertiser opens the portal. */
export const portalBase = (role: string) => (role === "entrepreneur" ? "/engine/ads" : role === "vendor" || role === "retailer" ? "/seller/ads/sky" : "/advertise");

/* ── Wallet ───────────────────────────────────────────────────────────────────────────── */

/** Credit (+) or debit (−) a wallet and write a ledger row. A debit that would overdraw is refused (returns false). */
export async function walletMove(advertiserId: number, kind: "topup" | "refund" | "adjust" | "bonus", amount: number, ref: { type: string; key: string }, note: string, staffId: number | null = null): Promise<boolean> {
  return transaction(async (conn) => {
    const ins = await exec("INSERT IGNORE INTO sky_ad_ledger (advertiser_id, kind, amount, ref_type, ref_key, note, staff_id) VALUES (?, ?, ?, ?, ?, ?, ?)", [advertiserId, kind, amount, ref.type, ref.key, note.slice(0, 255), staffId], conn);
    if (!ins.affectedRows) return false; // already applied (idempotent per ref)
    const upd = await exec("UPDATE sky_ad_advertisers SET balance = balance + ? WHERE id = ? AND balance + ? >= 0", [amount, advertiserId, amount], conn);
    if (!upd.affectedRows) throw new Error("INSUFFICIENT"); // rolls the ledger row back
    return true;
  }).catch((e) => {
    if (e instanceof Error && e.message === "INSUFFICIENT") return false;
    throw e;
  });
}

/**
 * Charge ad spend: takes `amount` from the wallet (never below 0) and adds it to the campaign's totals and day row.
 * Returns the amount actually charged (0 when the wallet is empty).
 */
export async function chargeCampaign(c: { id: number; advertiser_id: number }, amount: number, day = todayStr()): Promise<number> {
  if (amount <= 0) return 0;
  const take = await exec("UPDATE sky_ad_advertisers SET balance = balance - ? WHERE id = ? AND balance >= ?", [amount, c.advertiser_id, amount]);
  if (!take.affectedRows) return 0;
  await exec("UPDATE sky_ad_campaigns SET spend = spend + ? WHERE id = ?", [amount, c.id]);
  await exec("INSERT INTO sky_ad_stats_daily (campaign_id, day, spend) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE spend = spend + VALUES(spend)", [c.id, day, amount]);
  await exec(
    "INSERT INTO sky_ad_ledger (advertiser_id, kind, amount, ref_type, ref_key, note) VALUES (?, 'spend', ?, 'campaign', ?, 'Ad spend') ON DUPLICATE KEY UPDATE amount = amount + VALUES(amount)",
    [c.advertiser_id, -amount, `${c.id}:${day}`],
  );
  return amount;
}

/** After any charge: stop what cannot run any more and warn about low balances. */
export async function afterCharge(campaignId: number) {
  const c = await one<{ id: number; advertiser_id: number; name: string; status: string; budget_total: number; spend: number; owner_role: string; owner_id: number; balance: number }>(
    `SELECT c.id, c.advertiser_id, c.name, c.status, c.budget_total, c.spend, a.owner_role, a.owner_id, a.balance
     FROM sky_ad_campaigns c JOIN sky_ad_advertisers a ON a.id = c.advertiser_id WHERE c.id = ?`,
    [campaignId],
  );
  if (!c || c.status !== "approved") return;
  const s = await getAdSettings();
  if (Number(c.spend) >= Number(c.budget_total) - 0.0001) {
    const r = await exec("UPDATE sky_ad_campaigns SET status = 'ended' WHERE id = ? AND status = 'approved'", [c.id]);
    if (r.affectedRows) {
      await exec("INSERT INTO sky_ad_review_log (campaign_id, action, note) VALUES (?, 'ended', 'Budget used')", [c.id]);
      await tellAdvertiser(c, "ad.budget_used", { name: c.name, spent: inr(Number(c.spend)) }, { link: `${portalBase(c.owner_role)}?tab=campaigns` });
      await emitEvent("ad.campaign.ended", { campaignId: c.id, reason: "budget", ownerRole: c.owner_role, ownerId: c.owner_id });
    }
  } else if (Number(c.balance) < 0.5) {
    const r = await exec("UPDATE sky_ad_campaigns SET status = 'paused', pause_reason = 'balance' WHERE advertiser_id = ? AND status = 'approved'", [c.advertiser_id]);
    if (r.affectedRows) await tellAdvertiser(c, "ad.wallet_empty", { name: c.name }, { link: `${portalBase(c.owner_role)}?tab=wallet`, dedupe: `adwallet:${c.advertiser_id}` });
  } else if (Number(c.balance) < s.low_balance_amount) {
    await tellAdvertiser(c, "ad.wallet_low", { balance: inr(Number(c.balance)) }, { link: `${portalBase(c.owner_role)}?tab=wallet`, dedupe: `adlow:${c.advertiser_id}` });
  }
}

/** Resume campaigns that were paused only because the wallet ran dry (called after a top-up). */
export async function resumeAfterTopup(advertiserId: number) {
  await exec("UPDATE sky_ad_campaigns SET status = 'approved', pause_reason = NULL WHERE advertiser_id = ? AND status = 'paused' AND pause_reason = 'balance' AND spend < budget_total", [advertiserId]);
}

export async function walletSummary(advertiserId: number) {
  const r = await one<{ topups: number; spend: number; refunds: number }>(
    `SELECT COALESCE(SUM(CASE WHEN kind IN ('topup','bonus','adjust') AND amount > 0 THEN amount END), 0) AS topups,
            COALESCE(-SUM(CASE WHEN kind = 'spend' THEN amount END), 0) AS spend,
            COALESCE(-SUM(CASE WHEN kind = 'refund' THEN amount END), 0) AS refunds
     FROM sky_ad_ledger WHERE advertiser_id = ?`,
    [advertiserId],
  );
  return { topups: Number(r?.topups ?? 0), spend: Number(r?.spend ?? 0), refunds: Number(r?.refunds ?? 0) };
}

export const listLedger = (advertiserId: number, limit = 60) =>
  query<{ id: number; kind: string; amount: number; ref_type: string; ref_key: string; note: string | null; created_at: string; updated_at: string }>(
    "SELECT id, kind, amount, ref_type, ref_key, note, created_at, updated_at FROM sky_ad_ledger WHERE advertiser_id = ? ORDER BY updated_at DESC, id DESC LIMIT ?",
    [advertiserId, limit],
  ).then((r) => r.map((x) => ({ ...x, amount: Number(x.amount) })));

export const receiptNumber = (id: number, at: string | Date) => `SKYAD-${new Date(at).getFullYear()}-${String(id).padStart(5, "0")}`;
