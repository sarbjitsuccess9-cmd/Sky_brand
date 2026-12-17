"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exec, one, query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { emitEvent } from "@/features/automation/emit";
import { notifyStaff } from "@/features/notifications/notify";
import { createEnquiry } from "@/features/enquiries";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { field } from "@/lib/utils";
import { automationQuestions, VISITOR_COOKIE, visitorOwner } from "./queries";
import { BUDGETS, TIMELINES, parseJson, scoreAutomation, type AnswerMap, showIf, parseAutoOptions } from "./lib";

export type FormState = { ok?: boolean; error?: string; code?: string; token?: string } | undefined;

const SLUG = /^[a-z0-9-]{1,80}$/;
const token = () => randomBytes(20).toString("hex");
const code = (p: string) => `${p}-${randomBytes(3).toString("hex").toUpperCase()}`;
const clip = (v: string, n: number) => v.trim().slice(0, n);

async function ensureVisitor(): Promise<string> {
  const jar = await cookies();
  const have = jar.get(VISITOR_COOKIE)?.value;
  if (have && /^[a-f0-9]{32}$/.test(have)) return have;
  const k = randomBytes(16).toString("hex");
  jar.set(VISITOR_COOKIE, k, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return k;
}

/* ── Interest list ────────────────────────────────────────────────────────────────────────── */
async function setPick(key: string, slug: string, on: boolean) {
  const v = await one<{ id: number }>("SELECT id FROM sky_ventures WHERE slug = ? AND is_published = 1", [slug]);
  if (!v) return;
  if (on) {
    const o = await visitorOwner();
    await exec("INSERT IGNORE INTO sky_venture_picks (visitor_key, venture_id, owner_role, owner_id) VALUES (?, ?, ?, ?)", [key, v.id, o?.role ?? null, o?.id ?? null]);
  } else {
    await exec("DELETE FROM sky_venture_picks WHERE visitor_key = ? AND venture_id = ?", [key, v.id]);
    const o = await visitorOwner();
    if (o) await exec("DELETE FROM sky_venture_picks WHERE owner_role = ? AND owner_id = ? AND venture_id = ?", [o.role, o.id, v.id]);
  }
}

export async function togglePickAction(slug: string, on: boolean): Promise<{ ok: boolean }> {
  if (!SLUG.test(slug) || !(await flag("ventures_public", true))) return { ok: false };
  const key = await ensureVisitor();
  if (!await allowShared(`vpick:${key}`, 120, 60 * 60_000)) return { ok: false };
  await setPick(key, slug, on);
  revalidatePath("/future", "layout");
  return { ok: true };
}

/** The interest picker: replace the visitor's list with the chosen futures, then land on their own page. */
export async function savePicksAction(fd: FormData): Promise<void> {
  if (!(await flag("ventures_public", true))) redirect("/");
  const key = await ensureVisitor();
  const chosen = fd.getAll("slug").map(String).filter((s) => SLUG.test(s)).slice(0, 20);
  if (await allowShared(`vpick:${key}`, 60, 60 * 60_000)) {
    const have = (await query<{ slug: string }>("SELECT v.slug FROM sky_venture_picks p JOIN sky_ventures v ON v.id = p.venture_id WHERE p.visitor_key = ?", [key])).map((r) => r.slug);
    for (const s of have) if (!chosen.includes(s)) await setPick(key, s, false);
    for (const s of chosen) await setPick(key, s, true);
  }
  revalidatePath("/future", "layout");
  redirect(chosen.length ? "/future/mine" : "/future");
}

/* ── Request details & pricing ────────────────────────────────────────────────────────────── */
export async function requestDetailsAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await flag("ventures_requests", true))) return { error: "Requests are paused for a moment. Please try again soon." };
  if (field(fd, "website")) return { ok: true, code: "SENT" }; // honeypot
  const ip = await clientIp();
  if (!await allowShared(`vreq:${ip}`, 5, 60 * 60_000)) return { error: "You have sent a few requests already - please wait a little before sending another." };
  const slugs = [...new Set(fd.getAll("slug").map(String).filter((s) => SLUG.test(s)))].slice(0, 8);
  if (!slugs.length) return { error: "Choose at least one idea you would like details for." };
  const name = clip(field(fd, "name"), 120);
  const phone = clip(field(fd, "phone"), 30);
  const email = clip(field(fd, "email"), 160).toLowerCase();
  if (!name) return { error: "Tell us your name." };
  if (!phone && !email) return { error: "Leave a phone number or e-mail so our team can reach you. Nobody outside Sky sees it." };
  if (phone && !/^[0-9+\-\s]{10,15}$/.test(phone)) return { error: "That phone number does not look right." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That e-mail does not look right." };
  const vs = await query<{ id: number; slug: string; name: string }>("SELECT id, slug, name FROM sky_ventures WHERE slug IN (?) AND is_published = 1", [slugs]);
  if (!vs.length) return { error: "Those ideas are not available right now." };
  const budget = BUDGETS.some((b) => b.key === field(fd, "budget")) ? field(fd, "budget") : null;
  const timeline = TIMELINES.some((b) => b.key === field(fd, "timeline")) ? field(fd, "timeline") : null;
  const message = clip(field(fd, "message"), 1000);
  const city = clip(field(fd, "city"), 80);
  const state = clip(field(fd, "state"), 80);
  const key = await ensureVisitor();
  const owner = await visitorOwner();
  const names = vs.map((v) => v.name).join(", ");
  const need = `Would like details and pricing for: ${names}.${message ? ` ${message}` : ""}`;
  // Interested visitors become an enquiry + CRM lead. Staff decide who handles it (no auto-offer to partners).
  const enq = await createEnquiry({ category: "venture", need, name, phone, email, owner, city, state, budgetBand: budget && budget !== "not_sure" ? "above_5l" : "not_sure", urgency: timeline === "asap" ? "now" : timeline === "quarter" ? "this_month" : "exploring", source: "venture_enquiry", sourceRef: `venture:${vs[0]!.slug}`.slice(0, 60), autoOffer: false });
  if (!enq.ok) return { error: enq.error };
  const row = await one<{ lead_id: number | null }>("SELECT lead_id FROM sky_enquiries WHERE id = ?", [enq.id]);
  const tok = token();
  const c = code("VR");
  const r = await exec(
    `INSERT INTO sky_venture_requests (code, access_token, visitor_key, owner_role, owner_id, name, phone, email, city, state, budget_band, timeline, message, enquiry_id, lead_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [c, tok, key, owner?.role ?? null, owner?.id ?? null, name, phone || null, email || null, city || null, state || null, budget, timeline, message || null, enq.id, row?.lead_id ?? null],
  );
  for (const v of vs) {
    await exec("INSERT IGNORE INTO sky_venture_request_items (request_id, venture_id) VALUES (?, ?)", [r.insertId, v.id]);
    await setPick(key, v.slug, true);
  }
  await emitEvent("venture.requested", { requestId: r.insertId, code: c, ventures: vs.map((v) => v.slug), enquiryId: enq.id, userRole: owner?.role, userId: owner?.id }, owner);
  await notifyStaff({ topic: "leads", title: `Venture request ${c}: ${names}`.slice(0, 120), body: `${name.split(" ")[0]} asked for details and pricing. Approve to unlock plan prices for them.`, link: "/admin/ventures?tab=requests", dedupe: `vreq:${r.insertId}`, kind: "enquiry" });
  revalidatePath("/future", "layout");
  // Redirect from the server: the page re-renders with "you already asked" once the request exists, which would unmount this form before a client-side push could run.
  redirect(`/future/request/${tok}`);
}

/* ── Automate my business ─────────────────────────────────────────────────────────────────── */
export async function submitBriefAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await flag("automate_intake", true))) return { error: "The questionnaire is paused for a moment. Please try again soon." };
  if (field(fd, "website")) return { ok: true, code: "SENT" };
  const ip = await clientIp();
  if (!await allowShared(`vbrief:${ip}`, 4, 60 * 60_000)) return { error: "You have sent a few briefs already - please wait a little before sending another." };
  const business = clip(field(fd, "business_name"), 160);
  const contact = clip(field(fd, "contact_name"), 120);
  const phone = clip(field(fd, "phone"), 30);
  const email = clip(field(fd, "email"), 160).toLowerCase();
  if (!business) return { error: "Tell us the name of your business." };
  if (!contact) return { error: "Tell us your name." };
  if (!phone && !email) return { error: "Leave a phone number or e-mail so our specialist can reach you. Nobody outside Sky sees it." };
  if (phone && !/^[0-9+\-\s]{10,15}$/.test(phone)) return { error: "That phone number does not look right." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That e-mail does not look right." };
  const sector = /^[a-z0-9-]{0,60}$/.test(field(fd, "sector")) ? field(fd, "sector") : "";
  const bType = /^[a-z0-9-]{0,80}$/.test(field(fd, "business_type")) ? field(fd, "business_type") : "";
  const raw = parseJson<Record<string, unknown>>(field(fd, "answers"), {});
  const questions = await automationQuestions(sector);
  // Only keep answers to real questions, with real options. The score is computed here, never taken from the browser.
  const answers: AnswerMap = {};
  for (const q of questions) {
    const v = raw[q.q_key];
    if (v === undefined || v === null || v === "") continue;
    if (q.type === "choice" || q.type === "multi") {
      const ok = new Set(parseAutoOptions(q.options).map((o) => o.v));
      const vals = (Array.isArray(v) ? v : [v]).map(String).filter((x) => ok.has(x));
      if (vals.length) answers[q.q_key] = q.type === "multi" ? vals : vals[0];
    } else answers[q.q_key] = String(v).slice(0, q.type === "textarea" ? 1500 : 200);
  }
  const shown = questions.filter((q) => showIf(q.show_if, answers));
  const res = scoreAutomation(shown, answers);
  const slugs = res.suggestions.map((s) => s.slug).slice(0, 5);
  const named = slugs.length ? await query<{ slug: string; name: string }>("SELECT slug, name FROM sky_ventures WHERE slug IN (?) AND is_published = 1", [slugs]) : [];
  const suggestions = slugs.map((s) => named.find((n) => n.slug === s)).filter(Boolean) as { slug: string; name: string }[];
  const routes = await query<{ id: number; team_key: string; team_label: string; sectors: string | null; min_score: number; pro_offer: number }>("SELECT id, team_key, team_label, sectors, min_score, pro_offer FROM sky_automation_routes WHERE is_active = 1 ORDER BY sort_order, id");
  const route = routes.find((r) => res.score >= r.min_score && (!r.sectors || r.sectors.split(",").map((x) => x.trim()).includes(sector))) ?? routes[routes.length - 1] ?? null;
  const brief = { byGroup: res.byGroup, suggestions, score: res.score, tier: res.tier };
  const key = await ensureVisitor();
  const owner = await visitorOwner();
  const city = clip(field(fd, "city"), 80);
  const state = clip(field(fd, "state"), 80);
  const need = `Automation brief for ${business} (${res.score}/100, ${res.tier}). ${suggestions.length ? `Likely starting points: ${suggestions.map((s) => s.name).join(", ")}.` : ""}`;
  const enq = await createEnquiry({ category: "venture", need, name: contact, phone, email, owner, city, state, budgetBand: "not_sure", urgency: answers.timeline === "now" ? "now" : answers.timeline === "q" ? "this_month" : "exploring", source: "venture_enquiry", sourceRef: "automation:brief", autoOffer: !!route?.pro_offer, details: { business, sector, score: res.score } });
  const lead = enq.ok ? await one<{ lead_id: number | null }>("SELECT lead_id FROM sky_enquiries WHERE id = ?", [enq.id]) : null;
  const tok = token();
  const c = code("AB");
  const r = await exec(
    `INSERT INTO sky_automation_briefs (code, access_token, visitor_key, owner_role, owner_id, business_name, sector, business_type, contact_name, phone, email, city, state, answers, brief, score, tier, route_id, team_key, enquiry_id, lead_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [c, tok, key, owner?.role ?? null, owner?.id ?? null, business, sector || null, bType || null, contact, phone || null, email || null, city || null, state || null, JSON.stringify(answers), JSON.stringify(brief), res.score, res.tier, route?.id ?? null, route?.team_key ?? null, enq.ok ? enq.id : null, lead?.lead_id ?? null],
  );
  await emitEvent("automation.brief_submitted", { briefId: r.insertId, code: c, score: res.score, tier: res.tier, team: route?.team_key ?? null, userRole: owner?.role, userId: owner?.id }, owner);
  await notifyStaff({ topic: "leads", title: `Automation brief ${c}: ${business}`.slice(0, 120), body: `${res.score}/100 (${res.tier}). Routed to ${route?.team_label ?? "the general desk"}.`, link: `/admin/ventures/briefs/${r.insertId}`, dedupe: `abrief:${r.insertId}`, kind: "enquiry" });
  return { ok: true, code: c, token: tok };
}
