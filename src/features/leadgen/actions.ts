"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, query } from "@/lib/db";
import { AD_PROFILE_FEE, AD_PROFILE_GST, isAdPlatform, isFreeByPlan, labelOk, RESERVED_LABELS, SERVICES, SKY_DOMAIN, urlMatchesPlatform } from "./config";
import { sessionMember, type Member } from "./member";
import { fail, ok, type ActionResult } from "./types";

// Server actions for the lead generator. Each one re-reads the member from the session — ids from the browser are only
// used after an ownership check in SQL.
const phone = z.string().trim().regex(/^[+0-9 ()-]{8,20}$/, "Enter a phone number we can call.");
const text = (max: number) => z.string().trim().max(max);

async function member(): Promise<Member | null> {
  return sessionMember();
}
function refresh(m: Member) {
  revalidatePath(m.basePath);
  revalidatePath("/engine/growth");
}
const fd2o = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));

/* ── Platform connections ─────────────────────────────────────────────────────────────── */
export async function connectPlatformAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z.object({ platform: text(40), store_url: text(255).min(4, "Paste your store link.") }).safeParse(fd2o(fd));
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Check the form.");
  const p = await one<{ slug: string; name: string; domains: string; legacy_code: string | null }>("SELECT slug, name, domains, legacy_code FROM sky_platforms WHERE slug = ? AND is_active = 1 AND kind <> 'ads'", [v.data.platform]);
  if (!p) return fail("Choose a platform.");
  const url = urlMatchesPlatform(v.data.store_url, p.domains);
  if (!url.ok) return fail(url.error);
  await exec(
    `INSERT INTO sky_platform_connections (user_role, user_id, platform, store_url, status, connected_at) VALUES (?, ?, ?, ?, 'connected', NOW())
     ON DUPLICATE KEY UPDATE store_url = VALUES(store_url), status = 'connected', connected_at = NOW()`,
    [m.role, m.id, p.slug, url.url],
  );
  if (m.role === "entrepreneur" && p.legacy_code) await mirrorLegacy(m.id, p.legacy_code, url.url, true);
  refresh(m);
  return ok(`${p.name} is connected and live`);
}

export async function disconnectPlatformAction(fd: FormData): Promise<void> {
  const m = await member();
  if (!m) return;
  const slug = String(fd.get("platform") ?? "").slice(0, 40);
  await exec("UPDATE sky_platform_connections SET status = 'disconnected' WHERE user_role = ? AND user_id = ? AND platform = ?", [m.role, m.id, slug]);
  const p = await one<{ legacy_code: string | null }>("SELECT legacy_code FROM sky_platforms WHERE slug = ?", [slug]);
  if (m.role === "entrepreneur" && p?.legacy_code) await mirrorLegacy(m.id, p.legacy_code, null, false);
  refresh(m);
}

/** Keeps the PHP-era user_marketplace table in step for entrepreneurs (insert/update only the connection flags). */
async function mirrorLegacy(uid: number, code: string, url: string | null, connected: boolean) {
  const mi = await one<{ id: number }>("SELECT id FROM marketplace_integrations WHERE code = ?", [code]);
  if (!mi) return;
  const ex = await one<{ id: number }>("SELECT id FROM user_marketplace WHERE user_id = ? AND marketplace_id = ?", [uid, mi.id]);
  if (ex) await exec("UPDATE user_marketplace SET is_connected = ?, store_url = COALESCE(?, store_url), connected_at = IF(? = 1, NOW(), connected_at) WHERE id = ?", [connected ? 1 : 0, url, connected ? 1 : 0, ex.id]);
  else if (connected) await exec("INSERT INTO user_marketplace (user_id, marketplace_id, store_url, is_connected, connected_at) VALUES (?, ?, ?, 1, NOW())", [uid, mi.id, url]);
}

/** "I don't have a store there" → a representative helps open one (live chat / call). Recorded for staff. */
export async function requestPlatformHelpAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z.object({ platform: text(40), phone, note: text(500).optional() }).safeParse(fd2o(fd));
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Check the form.");
  const p = await one<{ slug: string; name: string }>("SELECT slug, name FROM sky_platforms WHERE slug = ? AND is_active = 1 AND kind <> 'ads'", [v.data.platform]);
  if (!p) return fail("Choose a platform.");
  const free = isFreeByPlan("platform_id", m.role, m.plan);
  await exec(
    `INSERT INTO sky_platform_connections (user_role, user_id, platform, status, contact_phone, note, requested_at) VALUES (?, ?, ?, 'setup_requested', ?, ?, NOW())
     ON DUPLICATE KEY UPDATE status = IF(status = 'connected', status, 'setup_requested'), contact_phone = VALUES(contact_phone), note = VALUES(note), requested_at = NOW()`,
    [m.role, m.id, p.slug, v.data.phone, v.data.note || null],
  );
  const open = await one<{ id: number }>("SELECT id FROM sky_service_requests WHERE requester_role = ? AND requester_id = ? AND kind = 'platform_id' AND subject = ? AND status IN ('requested','in_progress')", [m.role, m.id, p.slug]);
  if (!open) {
    await exec(
      "INSERT INTO sky_service_requests (requester_role, requester_id, kind, subject, plan_at_request, free_by_plan, contact_phone, notes) VALUES (?, ?, 'platform_id', ?, ?, ?, ?, ?)",
      [m.role, m.id, p.slug, m.plan, free ? 1 : 0, v.data.phone, v.data.note || null],
    );
  }
  refresh(m);
  return ok(`Thanks — a representative will call you about ${p.name}`);
}

/* ── Brand domain ─────────────────────────────────────────────────────────────────────── */
export async function checkDomainAction(raw: string): Promise<{ ok: boolean; label: string; fqdn: string; reason?: string }> {
  const m = await member();
  const label = String(raw ?? "").toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 40);
  const fqdn = `${label}.${SKY_DOMAIN}`;
  if (!m) return { ok: false, label, fqdn, reason: "Sign in to check names." };
  if (!labelOk(label)) return { ok: false, label, fqdn, reason: "Use 3–40 letters, numbers or hyphens." };
  if (RESERVED_LABELS.has(label)) return { ok: false, label, fqdn, reason: "That name is reserved." };
  const taken = await one<{ n: number }>(
    "SELECT (SELECT COUNT(*) FROM user_websites WHERE subdomain = ?) + (SELECT COUNT(*) FROM sky_domains WHERE fqdn = ? AND status <> 'released') AS n",
    [label, fqdn],
  );
  if (Number(taken?.n ?? 0) > 0) return { ok: false, label, fqdn, reason: "Already taken — try another." };
  return { ok: true, label, fqdn };
}

export async function claimDomainAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const own = String(fd.get("type")) === "own";
  if (own) {
    const host = String(fd.get("name") ?? "").toLowerCase().trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(host) || host.endsWith(`.${SKY_DOMAIN}`)) return fail("Enter your domain, like mybrand.com.");
    const dup = await one<{ id: number }>("SELECT id FROM sky_domains WHERE fqdn = ? AND status <> 'released'", [host]);
    if (dup) return fail("That domain is already linked to an account.");
    await exec("INSERT INTO sky_domains (name, fqdn, type, owner_role, owner_id, status) VALUES (?, ?, 'own', ?, ?, 'pending_dns')", [host.slice(0, 63), host, m.role, m.id]);
    refresh(m);
    return ok(`${host} saved — our team will send the DNS settings to connect it`);
  }
  const c = await checkDomainAction(String(fd.get("name") ?? ""));
  if (!c.ok) return fail(c.reason ?? "That name isn't available.");
  const mine = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_domains WHERE owner_role = ? AND owner_id = ? AND type = 'sky' AND status <> 'released'", [m.role, m.id]);
  if (Number(mine?.n) >= 3) return fail("You already have 3 skybrand.in names. Release one by asking support.");
  try {
    await exec("INSERT INTO sky_domains (name, fqdn, type, owner_role, owner_id, status) VALUES (?, ?, 'sky', ?, ?, 'claimed')", [c.label, c.fqdn, m.role, m.id]);
  } catch {
    return fail("Someone just claimed that name — try another.");
  }
  refresh(m);
  return ok(`${c.fqdn} is yours`);
}

/* ── Staff help (service requests) ────────────────────────────────────────────────────── */
export async function requestServiceAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z.object({ kind: z.enum(["leadgen_setup", "documentation", "supplier_sourcing", "website", "platform_id", "other"]), subject: text(160).optional(), phone, notes: text(800).optional() }).safeParse(fd2o(fd));
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Check the form.");
  const free = isFreeByPlan(v.data.kind, m.role, m.plan);
  const open = await one<{ id: number }>("SELECT id FROM sky_service_requests WHERE requester_role = ? AND requester_id = ? AND kind = ? AND COALESCE(subject, '') = ? AND status IN ('requested','in_progress')", [m.role, m.id, v.data.kind, v.data.subject ?? ""]);
  if (open) return ok("You already have this request open — an agent will be in touch", open.id);
  const r = await exec(
    "INSERT INTO sky_service_requests (requester_role, requester_id, kind, subject, plan_at_request, free_by_plan, contact_phone, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [m.role, m.id, v.data.kind, v.data.subject || null, m.plan, free ? 1 : 0, v.data.phone, v.data.notes || null],
  );
  refresh(m);
  return ok(free ? `${SERVICES[v.data.kind]!.label} requested — included in your plan` : `${SERVICES[v.data.kind]!.label} requested — an agent will quote you on the call`, r.insertId);
}

export async function rateRequestAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z.object({ id: z.coerce.number().int().positive(), stars: z.coerce.number().int().min(1).max(5), comment: text(500).optional() }).safeParse(fd2o(fd));
  if (!v.success) return fail("Choose 1 to 5 stars.");
  const r = await one<{ id: number; assigned_agent: string | null }>("SELECT id, assigned_agent FROM sky_service_requests WHERE id = ? AND requester_role = ? AND requester_id = ? AND status = 'done' AND rated = 0", [v.data.id, m.role, m.id]);
  if (!r) return fail("This request can't be rated.");
  await exec("INSERT INTO sky_ratings (target_type, target_role, target_id, rater_role, rater_id, stars, comment) VALUES ('agent', 'staff', ?, ?, ?, ?, ?)", [r.id, m.role, m.id, v.data.stars, v.data.comment || null]);
  await exec("UPDATE sky_service_requests SET rated = 1 WHERE id = ?", [r.id]);
  refresh(m);
  return ok("Thanks for rating your agent");
}

/* ── Ad accounts & history ────────────────────────────────────────────────────────────── */
export async function linkAdAccountAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z.object({ platform: text(40), account_ref: text(120).min(3, "Enter your ad account id or profile link.") }).safeParse(fd2o(fd));
  if (!v.success || !isAdPlatform(v.data.platform)) return fail(v.success ? "Choose an ad platform." : (v.error.issues[0]?.message ?? "Check the form."));
  await exec(
    `INSERT INTO ad_platform_accounts (user_role, user_id, platform, account_ref, has_profile, status) VALUES (?, ?, ?, ?, 1, 'linked')
     ON DUPLICATE KEY UPDATE account_ref = VALUES(account_ref), has_profile = 1, status = IF(status IN ('setup_requested','setup_paid'), 'linked', status)`,
    [m.role, m.id, v.data.platform, v.data.account_ref],
  );
  refresh(m);
  return ok("Account linked — your history tracker is free. Import your daily numbers below.");
}

/** No ad profile yet → our agents create it: ₹150 + GST per platform. Returns the service request id to pay for. */
export async function requestAdProfileAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z.object({ platform: text(40), phone }).safeParse(fd2o(fd));
  if (!v.success || !isAdPlatform(v.data.platform)) return fail(v.success ? "Choose an ad platform." : (v.error.issues[0]?.message ?? "Check the form."));
  const existing = await one<{ id: number; payment_status: string }>("SELECT id, payment_status FROM sky_service_requests WHERE requester_role = ? AND requester_id = ? AND kind = 'ad_profile' AND subject = ? AND status IN ('requested','in_progress')", [m.role, m.id, v.data.platform]);
  let id = existing?.id;
  if (!id) {
    id = (
      await exec(
        "INSERT INTO sky_service_requests (requester_role, requester_id, kind, subject, plan_at_request, free_by_plan, price, gst_percent, payment_status, contact_phone) VALUES (?, ?, 'ad_profile', ?, ?, 0, ?, ?, 'pending', ?)",
        [m.role, m.id, v.data.platform, m.plan, AD_PROFILE_FEE, AD_PROFILE_GST, v.data.phone],
      )
    ).insertId;
  }
  await exec(
    `INSERT INTO ad_platform_accounts (user_role, user_id, platform, has_profile, status, request_id) VALUES (?, ?, ?, 0, 'setup_requested', ?)
     ON DUPLICATE KEY UPDATE has_profile = 0, request_id = VALUES(request_id), status = IF(status = 'linked', status, 'setup_requested')`,
    [m.role, m.id, v.data.platform, id],
  );
  refresh(m);
  return ok(`Setup requested — pay ₹${AD_PROFILE_FEE} + GST to start`, id);
}

const num = (x: unknown) => {
  const n = Number(String(x ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const HEAD: Record<string, string> = { date: "date", day: "date", impressions: "impressions", impr: "impressions", reach: "reach", clicks: "clicks", spend: "spend", cost: "spend", conversions: "conversions", orders: "conversions", sales: "sales", revenue: "sales" };

/** Paste daily numbers (CSV) exported from Amazon Ads / Meta Ads Manager / Google Ads, or a single manual row. */
export async function importAdStatsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const accountId = Number(fd.get("account_id"));
  const acct = await one<{ id: number }>("SELECT id FROM ad_platform_accounts WHERE id = ? AND user_role = ? AND user_id = ?", [accountId, m.role, m.id]);
  if (!acct) return fail("Link this ad account first.");
  const lines = String(fd.get("csv") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 400);
  if (!lines.length) return fail("Paste at least one row: date, impressions, clicks, spend.");
  const first = lines[0]!.split(/[,;\t]/).map((c) => c.trim().toLowerCase());
  const hasHeader = first.some((c) => HEAD[c] && c !== "");
  const cols = hasHeader ? first.map((c) => HEAD[c] ?? "") : ["date", "impressions", "clicks", "spend", "conversions", "sales", "reach"];
  let n = 0;
  for (const line of hasHeader ? lines.slice(1) : lines) {
    const cells = line.split(/[,;\t]/).map((c) => c.trim());
    const row: Record<string, string> = {};
    cols.forEach((c, i) => c && (row[c] = cells[i] ?? ""));
    const d = (row.date ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? (row.date ?? "").match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
    if (!d) continue;
    const iso = d[1]!.length === 4 ? `${d[1]}-${d[2]}-${d[3]}` : `${d[3]}-${d[2]}-${d[1]}`;
    if (iso > new Date().toISOString().slice(0, 10)) continue;
    await exec(
      `INSERT INTO ad_platform_stats (account_id, stat_date, impressions, reach, clicks, spend, conversions, sales, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'csv')
       ON DUPLICATE KEY UPDATE impressions = VALUES(impressions), reach = VALUES(reach), clicks = VALUES(clicks), spend = VALUES(spend), conversions = VALUES(conversions), sales = VALUES(sales), source = 'csv'`,
      [acct.id, iso, Math.round(num(row.impressions)), Math.round(num(row.reach)), Math.round(num(row.clicks)), num(row.spend), Math.round(num(row.conversions)), num(row.sales)],
    );
    n++;
  }
  if (!n) return fail("No rows had a date like 2026-11-30 or 30/11/2026.");
  await exec("UPDATE ad_platform_accounts SET status = 'active' WHERE id = ? AND status = 'linked'", [acct.id]);
  refresh(m);
  return ok(`${n} day${n === 1 ? "" : "s"} imported`);
}

/* ── Leads ────────────────────────────────────────────────────────────────────────────── */
export async function addLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z
    .object({ name: text(120).min(2, "Add the person's name."), phone: text(20).optional(), email: text(160).optional(), city: text(80).optional(), interest: text(255).optional(), platform: text(40).default("manual") })
    .safeParse(fd2o(fd));
  if (!v.success) return fail(v.error.issues[0]?.message ?? "Check the form.");
  if (!v.data.phone && !v.data.email) return fail("Add a phone number or an email so you can reach them.");
  const r = await exec("INSERT INTO leadgen_leads (user_role, user_id, platform, name, phone, email, city, interest) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
    m.role, m.id, v.data.platform || "manual", v.data.name, v.data.phone || null, v.data.email || null, v.data.city || null, v.data.interest || null,
  ]);
  refresh(m);
  return ok("Lead added", r.insertId);
}

export async function updateLeadAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const v = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["new", "contacted", "qualified", "won", "lost"]), notes: text(2000).optional() }).safeParse(fd2o(fd));
  if (!v.success) return fail("Choose a status.");
  const r = await exec("UPDATE leadgen_leads SET status = ?, notes = ? WHERE id = ? AND user_role = ? AND user_id = ?", [v.data.status, v.data.notes || null, v.data.id, m.role, m.id]);
  if (!r.affectedRows) return fail("Lead not found.");
  const { noteStatusChange } = await import("./admin/core"); // Sky-sent leads: record conversions in the delivery log
  await noteStatusChange({ role: m.role, id: m.id, name: m.name }, v.data.id, v.data.status).catch(() => undefined);
  refresh(m);
  return ok("Lead updated");
}

/* ── Impression packs ─────────────────────────────────────────────────────────────────── */
/** Creates the order to pay for (refId for PayButton purpose "lead_pack"). The price is read from the pack, not the browser. */
export async function buyPackAction(packId: number): Promise<ActionResult> {
  const m = await member();
  if (!m) return fail("Please sign in again.");
  const [pack] = await query<{ id: number; impressions: number; price: number }>("SELECT id, impressions, price FROM leadgen_packs WHERE id = ? AND is_active = 1", [Number(packId)]);
  if (!pack) return fail("That pack isn't available.");
  const open = await one<{ id: number }>("SELECT id FROM leadgen_pack_orders WHERE user_role = ? AND user_id = ? AND pack_id = ? AND status IN ('pending','pay_on_call') ORDER BY id DESC LIMIT 1", [m.role, m.id, pack.id]);
  if (open) return ok("Ready to pay", open.id);
  const r = await exec("INSERT INTO leadgen_pack_orders (user_role, user_id, pack_id, impressions, amount, gst_percent) VALUES (?, ?, ?, ?, ?, 18)", [m.role, m.id, pack.id, pack.impressions, pack.price]);
  return ok("Ready to pay", r.insertId);
}
