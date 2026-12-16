"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one, transaction } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import type { ActionResult } from "@/features/admin/types";
import { emitEvent } from "@/features/automation/emit";
import { notify } from "@/features/notifications/notify";
import { logActivity } from "@/features/leads/core";
import { field } from "@/lib/utils";
import { BRIEF_STATUSES, PIPELINE, cols, splitLines } from "./lib";

const MODULE = "ventures";
const res = (ok: boolean, message: string): ActionResult => ({ ok, message, ts: Date.now() });
const num = (fd: FormData, k: string) => Number(field(fd, k)) || 0;
const flagOn = (fd: FormData, k: string) => (fd.get(k) ? 1 : 0);
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const log = (action: string, id: number | string | null, detail: string, type = "venture") => audit({ action, module: MODULE, targetType: type, targetId: id, detail });
const touch = () => {
  revalidatePath("/admin/ventures", "layout");
  revalidatePath("/future", "layout");
};

const STATUSES = ["concept", "roadmap", "available"];
const AUTOS = ["manual", "assisted", "automated", "autonomous"];
const KINDS = ["equipment", "software", "space", "utility", "people"];
const MEDIA_KINDS = ["image", "video", "diagram"];
const safePath = (p: string) => (/^(\/media\/|\/uploads\/|https:\/\/)[^\s"'<>]*$/.test(p) ? p : "");

/** Create a draft venture and open its editor. */
export async function createVentureAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const name = field(fd, "name").slice(0, 150);
  if (name.length < 3) return res(false, "Give the idea a name (at least 3 letters).");
  let slug = slugOf(field(fd, "slug") || name);
  if (!slug) return res(false, "The web address needs letters or numbers.");
  if (await one("SELECT id FROM sky_ventures WHERE slug = ?", [slug])) slug = `${slug}-${Date.now().toString(36).slice(-3)}`;
  const r = await exec("INSERT INTO sky_ventures (slug, name, tagline, status, motif, is_published, sort_order) VALUES (?, ?, ?, 'concept', 'grid', 0, 99)", [slug, name, field(fd, "tagline").slice(0, 255) || null]);
  await log("venture.create", r.insertId, `${name} (${slug})`);
  void s;
  touch();
  redirect(`/admin/ventures/${r.insertId}`);
}

export async function saveVentureAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const before = await one<{ id: number; slug: string }>("SELECT id, slug FROM sky_ventures WHERE id = ?", [id]);
  if (!before) return res(false, "That idea no longer exists.");
  const name = field(fd, "name").slice(0, 150);
  if (name.length < 3) return res(false, "Give the idea a name (at least 3 letters).");
  const slug = slugOf(field(fd, "slug") || name);
  if (await one("SELECT id FROM sky_ventures WHERE slug = ? AND id <> ?", [slug, id])) return res(false, "Another idea already uses that web address.");
  const status = STATUSES.includes(field(fd, "status")) ? field(fd, "status") : "concept";
  const caps = splitLines(field(fd, "capabilities")).map((l) => { const [label, band] = cols(l, 2); return { label, band }; }).filter((x) => x.label);
  const roi = splitLines(field(fd, "roi")).map((l) => { const [title, body] = cols(l, 2); return { title, body }; }).filter((x) => x.title);
  const faqs = splitLines(field(fd, "faqs")).map((l) => { const [q, a] = cols(l, 2); return { q, a }; }).filter((x) => x.q && x.a);
  const team = splitLines(field(fd, "team")).map((l) => { const [role, skills] = cols(l, 2); return { role, skills }; }).filter((x) => x.role);
  const compliance = splitLines(field(fd, "compliance"));
  const stages = splitLines(field(fd, "stages")).map((l, i) => { const [title, body, role, tool, auto, dur] = cols(l, 6); return [i + 1, title.slice(0, 150), body, role.slice(0, 120) || null, tool.slice(0, 160) || null, AUTOS.includes(auto) ? auto : "assisted", dur.slice(0, 60) || null]; }).filter((x) => x[1]);
  const infra = splitLines(field(fd, "infra")).map((l, i) => { const [kind, n, detail, qty] = cols(l, 4); return [i + 1, KINDS.includes(kind) ? kind : "equipment", n.slice(0, 150), detail.slice(0, 255) || null, qty.slice(0, 60) || null]; }).filter((x) => x[2]);
  const plans = splitLines(field(fd, "plans")).map((l, i) => {
    const [n, best, summary, mn, mx, inc] = cols(l, 6);
    const lo = Number(mn), hi = Number(mx);
    return [i + 1, n.slice(0, 100), best.slice(0, 255) || null, summary.slice(0, 500) || null, inc.split(";").map((x) => x.trim()).filter(Boolean).join("\n") || null, Number.isFinite(lo) && mn !== "" ? Math.round(lo * 100000) : null, Number.isFinite(hi) && mx !== "" ? Math.round(hi * 100000) : null];
  }).filter((x) => x[1]);
  const media = splitLines(field(fd, "media")).map((l, i) => { const [kind, src, poster, caption] = cols(l, 4); return [i + 1, MEDIA_KINDS.includes(kind) ? kind : "image", safePath(src), safePath(poster) || null, caption.slice(0, 255) || null]; }).filter((x) => x[2]);
  await transaction(async (conn) => {
    await exec(
      `UPDATE sky_ventures SET slug = ?, category_id = ?, name = ?, tagline = ?, status = ?, story = ?, problem = ?, solution = ?, replaces_slug = ?, replaces_label = ?, replaces_sector = ?, motif = ?, hero_image = ?, hero_video = ?, hero_poster = ?, timeline_text = ?,
        capabilities = ?, roi = ?, faqs = ?, compliance = ?, team = ?, tags = ?, is_featured = ?, is_published = ?, sort_order = ?, seo_title = ?, seo_description = ? WHERE id = ?`,
      [slug, num(fd, "category_id") || null, name, field(fd, "tagline").slice(0, 255) || null, status, field(fd, "story") || null, field(fd, "problem") || null, field(fd, "solution") || null, field(fd, "replaces_slug").slice(0, 80) || null, field(fd, "replaces_label").slice(0, 150) || null, field(fd, "replaces_sector").slice(0, 60) || null,
        field(fd, "motif").slice(0, 30) || null, safePath(field(fd, "hero_image")) || null, safePath(field(fd, "hero_video")) || null, safePath(field(fd, "hero_poster")) || null, field(fd, "timeline_text").slice(0, 255) || null,
        JSON.stringify(caps), JSON.stringify(roi), JSON.stringify(faqs), JSON.stringify(compliance), JSON.stringify(team), field(fd, "tags").slice(0, 255) || null, flagOn(fd, "is_featured"), flagOn(fd, "is_published"), num(fd, "sort_order"), field(fd, "seo_title").slice(0, 160) || null, field(fd, "seo_description").slice(0, 255) || null, id],
      conn,
    );
    for (const t of ["sky_venture_stages", "sky_venture_infra", "sky_venture_plans", "sky_venture_media"]) await exec(`DELETE FROM ${t} WHERE venture_id = ?`, [id], conn);
    for (const s of stages) await exec("INSERT INTO sky_venture_stages (venture_id, step_no, title, body, role, tool, automation, duration) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [id, ...s], conn);
    for (const s of infra) await exec("INSERT INTO sky_venture_infra (venture_id, sort_order, kind, name, detail, qty) VALUES (?, ?, ?, ?, ?, ?)", [id, ...s], conn);
    for (const s of plans) await exec("INSERT INTO sky_venture_plans (venture_id, sort_order, name, best_for, summary, includes, price_min, price_max) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [id, ...s], conn);
    for (const s of media) await exec("INSERT INTO sky_venture_media (venture_id, sort_order, kind, src, poster, caption) VALUES (?, ?, ?, ?, ?, ?)", [id, ...s], conn);
  });
  await log("venture.update", id, `${name}: ${stages.length} stages, ${infra.length} infra, ${plans.length} plans, ${media.length} media${flagOn(fd, "is_published") ? "" : " (draft)"}`);
  touch();
  revalidatePath(`/future/${slug}`);
  return res(true, "Saved");
}

export async function toggleVentureAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const on = flagOn(fd, "on");
  await exec("UPDATE sky_ventures SET is_published = ? WHERE id = ?", [on, id]);
  await log(on ? "venture.publish" : "venture.unpublish", id, "");
  touch();
  return res(true, on ? "Published" : "Moved to draft");
}

export async function deleteVentureAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "id");
  const v = await one<{ name: string }>("SELECT name FROM sky_ventures WHERE id = ?", [id]);
  if (!v) return res(false, "Already gone.");
  await transaction(async (conn) => {
    for (const t of ["sky_venture_stages", "sky_venture_infra", "sky_venture_plans", "sky_venture_media", "sky_venture_picks", "sky_venture_request_items"]) await exec(`DELETE FROM ${t} WHERE venture_id = ?`, [id], conn);
    await exec("DELETE FROM sky_ventures WHERE id = ?", [id], conn);
  });
  await log("venture.delete", id, v.name);
  touch();
  redirect("/admin/ventures");
}

/* ── requests ── */
export async function updateRequestAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const r = await one<{ id: number; code: string; status: string; access_token: string; owner_role: string | null; owner_id: number | null; lead_id: number | null; name: string }>("SELECT id, code, status, access_token, owner_role, owner_id, lead_id, name FROM sky_venture_requests WHERE id = ?", [id]);
  if (!r) return res(false, "That request no longer exists.");
  const intent = field(fd, "intent");
  if (intent === "approve") {
    if (r.status === "approved") return res(true, "Already approved");
    await exec("UPDATE sky_venture_requests SET status = 'approved', decided_by = ?, decided_at = NOW(), decline_reason = NULL, pipeline = IF(pipeline = 'new', 'specialist', pipeline), assignee_staff_id = COALESCE(assignee_staff_id, ?) WHERE id = ?", [s.uid, s.uid, id]);
    if (r.lead_id) await logActivity(r.lead_id, "note", s.uid, `Venture request ${r.code} approved - plan prices unlocked for the visitor.`);
    if (r.owner_role && r.owner_id) await notify({ to: { role: r.owner_role, id: r.owner_id }, topic: "leads", title: "Your plan prices are ready", body: `Request ${r.code} was approved. Open it to see the planning bands.`, link: `/future/request/${r.access_token}`, dedupe: `vreq-ok:${id}`, kind: "enquiry" });
    await emitEvent("venture.request_approved", { requestId: id, code: r.code }, { role: "admin", id: s.uid });
    await log("venture.request.approve", id, r.code, "venture_request");
  } else if (intent === "decline") {
    const reason = field(fd, "reason").slice(0, 255) || "We could not take this one forward right now.";
    await exec("UPDATE sky_venture_requests SET status = 'declined', decided_by = ?, decided_at = NOW(), decline_reason = ?, pipeline = 'lost' WHERE id = ?", [s.uid, reason, id]);
    if (r.lead_id) await logActivity(r.lead_id, "note", s.uid, `Venture request ${r.code} declined: ${reason}`);
    await log("venture.request.decline", id, `${r.code}: ${reason}`, "venture_request");
  } else if (intent === "reopen") {
    await exec("UPDATE sky_venture_requests SET status = 'pending', decided_by = NULL, decided_at = NULL, decline_reason = NULL WHERE id = ?", [id]);
    await log("venture.request.reopen", id, r.code, "venture_request");
  } else if (intent === "assign") {
    const staff = num(fd, "staff") || null;
    const pipeline = PIPELINE.includes(field(fd, "pipeline") as (typeof PIPELINE)[number]) ? field(fd, "pipeline") : "new";
    await exec("UPDATE sky_venture_requests SET assignee_staff_id = ?, pipeline = ? WHERE id = ?", [staff, pipeline, id]);
    if (staff && staff !== s.uid) await notify({ to: { role: "admin", id: staff }, topic: "leads", title: `Venture request ${r.code} is yours`, body: `${r.name.split(" ")[0]} - open it to follow up.`, link: "/admin/ventures?tab=requests", dedupe: `vreq-as:${id}:${staff}`, kind: "enquiry" });
    await log("venture.request.assign", id, `${r.code} -> staff ${staff ?? "none"}, ${pipeline}`, "venture_request");
  } else return res(false, "Nothing to do.");
  touch();
  return res(true, intent === "approve" ? "Approved - prices are now visible to them" : intent === "decline" ? "Declined" : "Saved");
}

/* ── briefs ── */
export async function updateBriefAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const b = await one<{ code: string; assignee_staff_id: number | null; lead_id: number | null; status: string }>("SELECT code, assignee_staff_id, lead_id, status FROM sky_automation_briefs WHERE id = ?", [id]);
  if (!b) return res(false, "That brief no longer exists.");
  const status = (BRIEF_STATUSES as readonly string[]).includes(field(fd, "status")) ? field(fd, "status") : b.status;
  const staff = num(fd, "staff") || null;
  await exec("UPDATE sky_automation_briefs SET status = ?, assignee_staff_id = ?, staff_note = ? WHERE id = ?", [status, staff, field(fd, "note").slice(0, 4000) || null, id]);
  if (b.lead_id && status !== b.status) await logActivity(b.lead_id, "note", s.uid, `Automation brief ${b.code}: ${b.status} -> ${status}`);
  if (staff && staff !== b.assignee_staff_id && staff !== s.uid) await notify({ to: { role: "admin", id: staff }, topic: "leads", title: `Automation brief ${b.code} is yours`, body: "A business wants to automate. Open the brief.", link: `/admin/ventures/briefs/${id}`, dedupe: `abrief-as:${id}:${staff}`, kind: "enquiry" });
  await log("automation.brief.update", id, `${b.code}: ${status}`, "automation_brief");
  touch();
  return res(true, "Saved");
}

/* ── setup: categories, routes, questions ── */
export async function saveCategoryAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const name = field(fd, "name").slice(0, 100);
  if (!name) return res(false, "Give the category a name.");
  const slug = slugOf(field(fd, "slug") || name);
  const vals = [slug, name, field(fd, "blurb").slice(0, 255) || null, field(fd, "motif").slice(0, 30) || "grid", num(fd, "sort_order"), flagOn(fd, "is_active")];
  if (id) await exec("UPDATE sky_venture_categories SET slug = ?, name = ?, blurb = ?, motif = ?, sort_order = ?, is_active = ? WHERE id = ?", [...vals, id]);
  else await exec("INSERT INTO sky_venture_categories (slug, name, blurb, motif, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)", vals);
  await log("venture.category.save", id || slug, name, "venture_category");
  touch();
  return res(true, "Saved");
}

export async function saveRouteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const name = field(fd, "name").slice(0, 120);
  if (!name) return res(false, "Give the route a name.");
  const teamLabel = field(fd, "team_label").slice(0, 120) || name;
  const vals = [name, slugOf(field(fd, "team_key") || teamLabel).slice(0, 40).replace(/-/g, "_"), teamLabel, field(fd, "sectors").replace(/\s+/g, "").slice(0, 500) || null, num(fd, "min_score"), flagOn(fd, "pro_offer"), field(fd, "note").slice(0, 255) || null, num(fd, "sort_order"), flagOn(fd, "is_active")];
  if (id) await exec("UPDATE sky_automation_routes SET name = ?, team_key = ?, team_label = ?, sectors = ?, min_score = ?, pro_offer = ?, note = ?, sort_order = ?, is_active = ? WHERE id = ?", [...vals, id]);
  else await exec("INSERT INTO sky_automation_routes (name, team_key, team_label, sectors, min_score, pro_offer, note, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", vals);
  await log("automation.route.save", id || name, name, "automation_route");
  touch();
  return res(true, "Saved");
}
export async function deleteRouteAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "id");
  await exec("DELETE FROM sky_automation_routes WHERE id = ?", [id]);
  await log("automation.route.delete", id, "", "automation_route");
  touch();
  return res(true, "Removed");
}

export async function saveAutoQuestionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "edit");
  const id = num(fd, "id");
  const label = field(fd, "label").slice(0, 255);
  const key = slugOf(field(fd, "q_key") || label).replace(/-/g, "_").slice(0, 40);
  if (!label || !key) return res(false, "A question needs wording.");
  const type = ["choice", "multi", "text", "textarea", "number"].includes(field(fd, "type")) ? field(fd, "type") : "choice";
  const grp = ["processes", "pain", "volume", "systems", "goal"].includes(field(fd, "grp")) ? field(fd, "grp") : "processes";
  const sector = field(fd, "sector").replace(/[^a-z0-9-]/g, "").slice(0, 60);
  const vals = [sector, grp, key, label, field(fd, "help").slice(0, 255) || null, type, field(fd, "options") || null, field(fd, "show_if").slice(0, 160) || null, num(fd, "sort_order"), flagOn(fd, "is_active")];
  try {
    if (id) await exec("UPDATE sky_automation_questions SET sector = ?, grp = ?, q_key = ?, label = ?, help = ?, type = ?, options = ?, show_if = ?, sort_order = ?, is_active = ? WHERE id = ?", [...vals, id]);
    else await exec("INSERT INTO sky_automation_questions (sector, grp, q_key, label, help, type, options, show_if, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", vals);
  } catch {
    return res(false, "That sector already has a question with this key.");
  }
  await log("automation.question.save", id || key, label, "automation_question");
  touch();
  return res(true, "Saved");
}
export async function deleteAutoQuestionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MODULE, "delete");
  const id = num(fd, "id");
  await exec("DELETE FROM sky_automation_questions WHERE id = ?", [id]);
  await log("automation.question.delete", id, "", "automation_question");
  touch();
  return res(true, "Removed");
}
