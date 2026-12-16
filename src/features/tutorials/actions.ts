"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one, query, transaction } from "@/lib/db";
import { field } from "@/lib/utils";
import { saveUpload, UploadError } from "@/lib/storage";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { clearFlagCache } from "@/features/admin/flags";
import { emitEvent } from "@/features/automation/emit";
import { isMood, isPose } from "@/components/ui/characters";
import type { ActionResult } from "@/features/admin/types";
import { AUDIENCE_ROLES, EXTRA_LANGS, PANELS, safePath, safeSelector } from "./types";

// Admin → Tutorials. Every action checks the "tutorials" permission and writes an audit line.
const ok = (message: string): ActionResult => { revalidatePath("/admin/tutorials", "layout"); revalidatePath("/help/tutorials", "layout"); return { ok: true, message, ts: Date.now() }; };
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const int = (fd: FormData, k: string, d = 0) => { const n = Number(field(fd, k)); return Number.isFinite(n) ? Math.round(n) : d; };
const url = (s: string) => (/^(https:\/\/|\/)[^\s<>"'\\]{1,290}$/.test(s) ? s : null);

const PANEL_KEYS: string[] = [...PANELS.map((p) => p.key), "any"];

/** i18n JSON from the form: one object per extra language, only the fields that were filled in. */
function i18nFrom(fd: FormData, keys: string[]): string | null {
  const out: Record<string, Record<string, string>> = {};
  for (const l of EXTRA_LANGS) {
    const o: Record<string, string> = {};
    for (const k of keys) {
      const v = field(fd, `${k}_${l.code}`);
      if (v) o[k] = v.slice(0, 2000);
    }
    if (Object.keys(o).length) out[l.code] = o;
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

function cleanRoute(v: string): string | null {
  if (!v) return "";
  return /^\/[A-Za-z0-9\-._~/*%]*$/.test(v) && v.length <= 200 ? v : null;
}

/* ── tours ─────────────────────────────────────────────────────────────────── */
export async function saveTourAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("tutorials", "edit");
  const id = int(fd, "id");
  const title = field(fd, "title");
  const slug = field(fd, "slug").toLowerCase();
  const kind = field(fd, "kind") === "tip" ? "tip" : "tour";
  const panel = field(fd, "panel");
  const route = cleanRoute(field(fd, "route"));
  const aud = fd.getAll("audience").map(String).filter((a) => (AUDIENCE_ROLES as readonly string[]).includes(a));
  const status = field(fd, "status") === "published" ? "published" : "draft";
  const pose = field(fd, "character_pose");
  const next = field(fd, "next_slug");
  const learn = field(fd, "learn_href");
  const video = field(fd, "video_url");
  if (title.length < 3) return fail("Give the tutorial a title (at least 3 letters).");
  if (!/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/.test(slug)) return fail("The address (slug) can use lowercase letters, numbers and dashes, 3 to 80 characters.");
  if (!PANEL_KEYS.includes(panel)) return fail("Choose which panel this belongs to.");
  if (route === null) return fail("The page must start with / and use only letters, numbers, dashes and * (for example /engine/pdf or /engine/billing/*).");
  if (!isPose(pose)) return fail("Choose a guide pose.");
  if (learn && !safePath(learn)) return fail("The Academy link must be a page on this site, starting with /.");
  if (video && !url(video)) return fail("The video must be an https:// link or a /media path.");
  if (next && next !== slug && !(await one("SELECT id FROM sky_tours WHERE slug = ?", [next]))) return fail("The next tutorial was not found.");
  const clash = await one<{ id: number }>("SELECT id FROM sky_tours WHERE slug = ? AND id <> ?", [slug, id]);
  if (clash) return fail("Another tutorial already uses that address.");
  const audience = aud.length && aud.length < AUDIENCE_ROLES.length ? aud.join(",") : "all";
  const vals = [slug, kind, panel, route, audience, title.slice(0, 160), field(fd, "summary").slice(0, 400), i18nFrom(fd, ["title", "summary"]), pose, Math.min(60, Math.max(1, int(fd, "est_minutes", 1))), fd.get("auto_offer") ? 1 : 0, next && next !== slug ? next : null, learn || null, video || null, status, int(fd, "sort_order", 100)];
  if (id) {
    const before = await one<{ status: string }>("SELECT status FROM sky_tours WHERE id = ?", [id]);
    if (!before) return fail("Tutorial not found.");
    await exec("UPDATE sky_tours SET slug=?, kind=?, panel=?, route=?, audience=?, title=?, summary=?, i18n=?, character_pose=?, est_minutes=?, auto_offer=?, next_slug=?, learn_href=?, video_url=?, status=?, sort_order=?, updated_by=? WHERE id=?", [...vals, s.uid, id]);
    await audit({ action: "tutorial.save", module: "tutorials", targetType: "tutorial", targetId: id, detail: `${title} (${status})` });
    if (before.status !== "published" && status === "published") void emitEvent("tutorial.published", { slug, title, panel }, { role: "admin", id: s.uid });
    return ok("Tutorial saved.");
  }
  const r = await exec("INSERT INTO sky_tours (slug, kind, panel, route, audience, title, summary, i18n, character_pose, est_minutes, auto_offer, next_slug, learn_href, video_url, status, sort_order, created_by, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [...vals, s.uid, s.uid]);
  await audit({ action: "tutorial.create", module: "tutorials", targetType: "tutorial", targetId: r.insertId, detail: title });
  redirect(`/admin/tutorials/${r.insertId}?created=1`);
}

export async function setTourStatusAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("tutorials", "edit");
  const id = int(fd, "id");
  const status = field(fd, "status") === "published" ? "published" : "draft";
  const t = await one<{ title: string; slug: string; panel: string; status: string }>("SELECT title, slug, panel, status FROM sky_tours WHERE id = ?", [id]);
  if (!t) return fail("Tutorial not found.");
  await exec("UPDATE sky_tours SET status = ?, updated_by = ? WHERE id = ?", [status, s.uid, id]);
  await audit({ action: status === "published" ? "tutorial.publish" : "tutorial.unpublish", module: "tutorials", targetType: "tutorial", targetId: id, detail: t.title });
  if (status === "published" && t.status !== "published") void emitEvent("tutorial.published", { slug: t.slug, title: t.title, panel: t.panel }, { role: "admin", id: s.uid });
  return ok(status === "published" ? `“${t.title}” is live.` : `“${t.title}” is switched off (kept as a draft).`);
}

export async function moveTourAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("tutorials", "edit");
  const id = int(fd, "id");
  const dir = field(fd, "dir") === "up" ? -1 : 1;
  const t = await one<{ panel: string }>("SELECT panel FROM sky_tours WHERE id = ?", [id]);
  if (!t) return fail("Tutorial not found.");
  const rows = await query<{ id: number }>("SELECT id FROM sky_tours WHERE panel = ? ORDER BY sort_order, id", [t.panel]);
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return ok("Already there.");
  [rows[i], rows[j]] = [rows[j]!, rows[i]!];
  await transaction(async (c) => { for (let k = 0; k < rows.length; k++) await exec("UPDATE sky_tours SET sort_order = ? WHERE id = ?", [(k + 1) * 10, rows[k]!.id], c); });
  await audit({ action: "tutorial.reorder", module: "tutorials", targetType: "tutorial", targetId: id, detail: dir < 0 ? "moved up" : "moved down" });
  return ok("Order changed.");
}

export async function duplicateTourAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission("tutorials", "edit");
  const t = await one<{ id: number; slug: string }>("SELECT id, slug FROM sky_tours WHERE id = ?", [int(fd, "id")]);
  if (!t) return fail("Tutorial not found.");
  let slug = `${t.slug}-copy`.slice(0, 76);
  for (let n = 2; await one("SELECT id FROM sky_tours WHERE slug = ?", [slug]); n++) slug = `${t.slug}-copy-${n}`.slice(0, 80);
  const newId = await transaction(async (c) => {
    const r = await exec("INSERT INTO sky_tours (slug, kind, panel, route, audience, title, summary, i18n, character_pose, est_minutes, auto_offer, next_slug, learn_href, video_url, cover_image, status, sort_order, created_by, updated_by) SELECT ?, kind, panel, route, audience, CONCAT(LEFT(title, 150), ' (copy)'), summary, i18n, character_pose, est_minutes, 0, next_slug, learn_href, video_url, cover_image, 'draft', sort_order + 5, ?, ? FROM sky_tours WHERE id = ?", [slug, s.uid, s.uid, t.id], c);
    await exec("INSERT INTO sky_tour_steps (tour_id, sort_order, title, body, checklist, i18n, selector, route, placement, character_pose, character_mood, image, video_url, cta_label, cta_href) SELECT ?, sort_order, title, body, checklist, i18n, selector, route, placement, character_pose, character_mood, image, video_url, cta_label, cta_href FROM sky_tour_steps WHERE tour_id = ?", [r.insertId, t.id], c);
    return r.insertId;
  });
  await audit({ action: "tutorial.duplicate", module: "tutorials", targetType: "tutorial", targetId: newId, detail: `copy of #${t.id}` });
  redirect(`/admin/tutorials/${newId}?created=1`);
}

export async function deleteTourAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("tutorials", "delete");
  const id = int(fd, "id");
  const t = await one<{ title: string }>("SELECT title FROM sky_tours WHERE id = ?", [id]);
  if (!t) return fail("Tutorial not found.");
  await exec("DELETE FROM sky_tour_progress WHERE tour_id = ?", [id]);
  await exec("DELETE FROM sky_tour_events WHERE tour_id = ?", [id]);
  await exec("DELETE FROM sky_tours WHERE id = ?", [id]); // steps go with it (foreign key)
  await audit({ action: "tutorial.delete", module: "tutorials", targetType: "tutorial", targetId: id, detail: t.title });
  redirect("/admin/tutorials?deleted=1");
}

/** The global switch (feature flag) for the help drawer, and the first-time offer card. */
export async function setHelpSwitchAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("tutorials", "edit");
  const key = field(fd, "flag") === "help_offers" ? "help_offers" : "help_drawer";
  const on = field(fd, "enabled") === "1";
  const label = key === "help_offers" ? "Offer first-time tours" : "Help drawer & guided tours";
  await exec("INSERT INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES (?, ?, ?, ?, 'global', 1) ON DUPLICATE KEY UPDATE enabled = VALUES(enabled)", [key, label, key === "help_offers" ? "Show a small tour offer the first time someone opens a page that has a tour." : "The round ? button with tutorials and spotlight tours in every panel.", on ? 1 : 0]);
  clearFlagCache();
  await audit({ action: "tutorial.switch", module: "tutorials", targetType: "flag", targetId: key, detail: on ? "switched on" : "switched off" });
  return ok(on ? `${label}: on for everyone.` : `${label}: off for everyone.`);
}

/* ── steps ─────────────────────────────────────────────────────────────────── */
async function image(fd: FormData): Promise<{ path: string | null; error?: string }> {
  const typed = field(fd, "image_url");
  try {
    const up = await saveUpload(fd.get("image_file") as File | null, "tutorials");
    if (up) return { path: up };
  } catch (e) {
    if (e instanceof UploadError) return { path: null, error: e.message };
    throw e;
  }
  if (fd.get("image_remove")) return { path: null };
  if (!typed) return { path: field(fd, "image_keep") || null };
  return url(typed) ? { path: typed } : { path: null, error: "The picture link must be https:// or a /media or /uploads path." };
}

export async function saveStepAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("tutorials", "edit");
  const id = int(fd, "id");
  const tourId = int(fd, "tour_id");
  const title = field(fd, "title");
  const body = field(fd, "body");
  const selector = field(fd, "selector");
  const route = field(fd, "route");
  const pose = field(fd, "character_pose");
  const mood = field(fd, "character_mood");
  const placement = field(fd, "placement");
  const video = field(fd, "video_url");
  const ctaLabel = field(fd, "cta_label");
  const ctaHref = field(fd, "cta_href");
  if (!(await one("SELECT id FROM sky_tours WHERE id = ?", [tourId]))) return fail("Tutorial not found.");
  if (title.length < 2) return fail("Give the step a short title.");
  if (body.length < 2) return fail("Write what the step says, in plain words.");
  if (selector && !safeSelector(selector)) return fail("That selector does not look like plain CSS (no < > { } ; or backslashes, up to 240 characters).");
  if (route && !cleanRoute(route)) return fail("The step page must start with / (for example /engine/billing).");
  if (pose && !isPose(pose)) return fail("Unknown pose.");
  if (mood && !isMood(mood)) return fail("Unknown expression.");
  if (!["auto", "top", "bottom", "left", "right"].includes(placement)) return fail("Unknown card position.");
  if (video && !url(video)) return fail("The loop must be an https:// link or a /media path (mp4 or webm, short and silent).");
  if (ctaHref && !(safePath(ctaHref) || url(ctaHref))) return fail("The button link must be a page on this site (starting with /) or an https:// link.");
  if (ctaHref && !ctaLabel) return fail("Give the button a label.");
  const img = await image(fd);
  if (img.error) return fail(img.error);
  const checklist = field(fd, "checklist").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8).map((l) => l.slice(0, 160)).join("\n");
  const vals = [title.slice(0, 160), body.slice(0, 2000), checklist || null, i18nFrom(fd, ["title", "body", "checklist", "cta"]), selector || null, route || null, placement, pose || null, mood || null, img.path, video || null, ctaLabel.slice(0, 80) || null, ctaHref || null];
  if (id) {
    const r = await exec("UPDATE sky_tour_steps SET title=?, body=?, checklist=?, i18n=?, selector=?, route=?, placement=?, character_pose=?, character_mood=?, image=?, video_url=?, cta_label=?, cta_href=? WHERE id=? AND tour_id=?", [...vals, id, tourId]);
    if (!r.affectedRows && !(await one("SELECT id FROM sky_tour_steps WHERE id = ?", [id]))) return fail("Step not found.");
    await audit({ action: "tutorial.step.save", module: "tutorials", targetType: "tutorial", targetId: tourId, detail: `step #${id}: ${title}` });
    return ok("Step saved.");
  }
  const max = await one<{ m: number | null }>("SELECT MAX(sort_order) AS m FROM sky_tour_steps WHERE tour_id = ?", [tourId]);
  const r = await exec("INSERT INTO sky_tour_steps (tour_id, sort_order, title, body, checklist, i18n, selector, route, placement, character_pose, character_mood, image, video_url, cta_label, cta_href) VALUES (?, ?, ?,?,?,?,?,?,?,?,?,?,?,?,?)", [tourId, (max?.m ?? 0) + 10, ...vals]);
  await audit({ action: "tutorial.step.add", module: "tutorials", targetType: "tutorial", targetId: tourId, detail: `step #${r.insertId}: ${title}` });
  return ok("Step added.");
}

export async function moveStepAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("tutorials", "edit");
  const id = int(fd, "id");
  const dir = field(fd, "dir") === "up" ? -1 : 1;
  const st = await one<{ tour_id: number }>("SELECT tour_id FROM sky_tour_steps WHERE id = ?", [id]);
  if (!st) return fail("Step not found.");
  const rows = await query<{ id: number }>("SELECT id FROM sky_tour_steps WHERE tour_id = ? ORDER BY sort_order, id", [st.tour_id]);
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return ok("Already there.");
  [rows[i], rows[j]] = [rows[j]!, rows[i]!];
  await transaction(async (c) => { for (let k = 0; k < rows.length; k++) await exec("UPDATE sky_tour_steps SET sort_order = ? WHERE id = ?", [(k + 1) * 10, rows[k]!.id], c); });
  await audit({ action: "tutorial.step.reorder", module: "tutorials", targetType: "tutorial", targetId: st.tour_id, detail: `step #${id} ${dir < 0 ? "up" : "down"}` });
  return ok("Step moved.");
}

export async function deleteStepAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("tutorials", "delete");
  const id = int(fd, "id");
  const st = await one<{ tour_id: number; title: string }>("SELECT tour_id, title FROM sky_tour_steps WHERE id = ?", [id]);
  if (!st) return fail("Step not found.");
  await exec("DELETE FROM sky_tour_steps WHERE id = ?", [id]);
  await audit({ action: "tutorial.step.delete", module: "tutorials", targetType: "tutorial", targetId: st.tour_id, detail: st.title });
  return ok("Step removed.");
}
