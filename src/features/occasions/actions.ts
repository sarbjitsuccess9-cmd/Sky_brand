"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { publicChanged } from "@/lib/publicCache";
import { slugify } from "@/lib/format";
import { field } from "@/lib/utils";
import type { ActionResult } from "@/features/admin/types";
import { MOTIFS } from "./art/motifs";

// Every action: permission first, validate, write, audit, refresh the cached public pages. Dates the admin types are plain days (no timezone).

const MOD = "occasions";
const done = (message: string): ActionResult => {
  publicChanged("site"); // the shell of every public page carries today's occasion slice
  try { revalidatePath("/occasions"); revalidatePath("/occasions/[slug]", "page"); } catch { /* outside a request */ }
  revalidatePath("/admin/occasions", "layout");
  return { ok: true, message, ts: Date.now() };
};
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const int = (fd: FormData, name: string, d = 0) => { const n = Number.parseInt(field(fd, name), 10); return Number.isFinite(n) ? n : d; };
const flag = (fd: FormData, name: string) => (fd.get(name) ? 1 : 0);
const HEX = /^#[0-9a-fA-F]{6}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (s: string) => DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const link = (s: string) => (s === "" ? null : /^\/(?!\/)[^\s]*$/.test(s) || /^https:\/\/[^\s]+$/.test(s) ? s : undefined); // site path or https only

export async function saveOccasion(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MOD, "edit");
  const id = int(fd, "id");
  const name = field(fd, "name").slice(0, 120);
  const motif = field(fd, "motif");
  if (name.length < 2) return fail("Give the occasion a name.");
  if (!Object.prototype.hasOwnProperty.call(MOTIFS, motif)) return fail("Choose a logo style from the list.");
  const tone = ["festive", "calm", "solemn"].includes(field(fd, "tone")) ? field(fd, "tone") : "festive";
  const category = ["national", "remembrance", "festival", "awareness"].includes(field(fd, "category")) ? field(fd, "category") : "festival";
  const region = field(fd, "region") === "global" ? "global" : "in";
  const a = field(fd, "color_a"), b = field(fd, "color_b");
  if ((a || b) && !(HEX.test(a) && HEX.test(b))) return fail("Colour overrides need two values like #b45309, or leave both empty.");
  const fm = int(fd, "fixed_month"), fd2 = int(fd, "fixed_day");
  if ((fm || fd2) && (fm < 1 || fm > 12 || fd2 < 1 || fd2 > 31)) return fail("Fixed date: month 1-12 and day 1-31, or leave both empty.");
  const cta = link(field(fd, "cta_href"));
  if (cta === undefined) return fail("The button link must start with / (a page on this site) or https://.");
  const slug = (field(fd, "slug") ? slugify(field(fd, "slug")) : slugify(name)).slice(0, 80);
  if (!slug) return fail("Give the occasion a short web name.");
  // a day that is observed in silence never carries motion or an offer, whatever the form says
  const solemn = tone === "solemn";
  const lead = Math.min(14, Math.max(0, solemn ? 0 : int(fd, "lead_days", 1)));
  const vals = [
    slug, name, region, category, tone, motif, a ? a : null, b ? b : null, fm || null, fd2 || null, lead, Math.min(14, Math.max(0, int(fd, "tail_days"))),
    Math.min(999, Math.max(0, int(fd, "priority", 50))), field(fd, "headline").slice(0, 160) || null, field(fd, "subline").slice(0, 255) || null,
    field(fd, "cta_label").slice(0, 60) || null, cta ?? null, field(fd, "history_title").slice(0, 160) || null, field(fd, "history_body").slice(0, 4000) || null,
    flag(fd, "logo_on"), flag(fd, "banner_on"), flag(fd, "history_on"), flag(fd, "app_on"), flag(fd, "enabled"),
  ];
  const clash = await one<{ id: number }>("SELECT id FROM sky_occasions WHERE slug = ? AND id <> ?", [slug, id]);
  if (clash) return fail("Another occasion already uses that web name.");
  const cols = "slug = ?, name = ?, region = ?, category = ?, tone = ?, motif = ?, color_a = ?, color_b = ?, fixed_month = ?, fixed_day = ?, lead_days = ?, tail_days = ?, priority = ?, headline = ?, subline = ?, cta_label = ?, cta_href = ?, history_title = ?, history_body = ?, logo_on = ?, banner_on = ?, history_on = ?, app_on = ?, enabled = ?";
  if (id) {
    const r = await exec(`UPDATE sky_occasions SET ${cols}, updated_by = ? WHERE id = ?`, [...vals, s.uid, id]);
    if (!r.affectedRows) return fail("That occasion was not found.");
    await audit({ action: "occasion.update", module: MOD, targetType: "occasion", targetId: id, detail: name });
    return done("Occasion saved.");
  }
  const r = await exec(`INSERT INTO sky_occasions SET ${cols}, updated_by = ?, sort_order = 500`, [...vals, s.uid]);
  await audit({ action: "occasion.create", module: MOD, targetType: "occasion", targetId: r.insertId, detail: name });
  return done("Occasion added. Now add the date(s) it falls on.");
}

export async function toggleOccasion(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const id = int(fd, "id");
  const on = field(fd, "enabled") === "1" ? 1 : 0;
  const r = await exec("UPDATE sky_occasions SET enabled = ? WHERE id = ?", [on, id]);
  if (!r.affectedRows) return fail("That occasion was not found.");
  await audit({ action: on ? "occasion.on" : "occasion.off", module: MOD, targetType: "occasion", targetId: id });
  return done(on ? "Switched on." : "Switched off.");
}

export async function deleteOccasion(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "delete");
  const id = int(fd, "id");
  const row = await one<{ name: string; is_seed: number }>("SELECT name, is_seed FROM sky_occasions WHERE id = ?", [id]);
  if (!row) return fail("That occasion was not found.");
  if (row.is_seed) return fail("Occasions that ship with Sky can be switched off, not deleted.");
  await exec("DELETE FROM sky_occasion_dates WHERE occasion_id = ?", [id]);
  await exec("DELETE FROM sky_occasions WHERE id = ?", [id]);
  await audit({ action: "occasion.delete", module: MOD, targetType: "occasion", targetId: id, detail: row.name });
  return done("Occasion deleted.");
}

export async function addOccasionDate(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const id = int(fd, "occasion_id");
  const from = field(fd, "starts_on");
  const to = field(fd, "ends_on") || from;
  if (!validDay(from) || !validDay(to)) return fail("Pick valid dates.");
  if (to < from) return fail("The last day cannot be before the first day.");
  if (Date.parse(to) - Date.parse(from) > 20 * 86_400_000) return fail("An observance can run up to 21 days.");
  if (!(await one("SELECT id FROM sky_occasions WHERE id = ?", [id]))) return fail("That occasion was not found.");
  await exec("INSERT INTO sky_occasion_dates (occasion_id, starts_on, ends_on, note) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE ends_on = VALUES(ends_on), note = VALUES(note)", [id, from, to, field(fd, "note").slice(0, 160) || null]);
  await audit({ action: "occasion.date", module: MOD, targetType: "occasion", targetId: id, detail: `${from}..${to}` });
  return done("Date added.");
}

export async function deleteOccasionDate(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const r = await exec("DELETE FROM sky_occasion_dates WHERE id = ?", [int(fd, "id")]);
  if (!r.affectedRows) return fail("That date was not found.");
  await audit({ action: "occasion.date.delete", module: MOD, targetType: "occasion", targetId: int(fd, "occasion_id") });
  return done("Date removed.");
}

export async function saveSettings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const tz = int(fd, "tz_minutes", 330);
  if (tz < -720 || tz > 840) return fail("Time offset must be between -720 and 840 minutes (India is 330).");
  const pairs: [string, string][] = [
    ["logo_on", flag(fd, "logo_on") ? "1" : "0"], ["banner_on", flag(fd, "banner_on") ? "1" : "0"], ["splash_on", flag(fd, "splash_on") ? "1" : "0"],
    ["icons_on", flag(fd, "icons_on") ? "1" : "0"], ["rush_on", flag(fd, "rush_on") ? "1" : "0"], ["region", field(fd, "region") === "global" ? "global" : "in"], ["tz_minutes", String(tz)],
  ];
  for (const [k, v] of pairs) await exec("INSERT INTO sky_occasion_settings (skey, svalue) VALUES (?, ?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)", [k, v]);
  await audit({ action: "occasion.settings", module: MOD, detail: pairs.map(([k, v]) => `${k}=${v}`).join(" ") });
  return done("Settings saved.");
}

/* ── Rush hours ─────────────────────────────────────────────────────────────────────── */
const mins = (s: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s); if (!m) return null; const v = Number(m[1]) * 60 + Number(m[2]); return Number(m[1]) <= 24 && Number(m[2]) < 60 && v <= 1440 ? v : null; };

export async function saveRush(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const id = int(fd, "id");
  const label = field(fd, "label").slice(0, 60);
  const s = mins(field(fd, "start")), e = mins(field(fd, "end"));
  if (label.length < 2) return fail("Give the window a name, like \"Evening rush\".");
  if (s === null || e === null) return fail("Use times like 07:00 and 10:00.");
  if (e <= s) return fail("A window ends after it starts (split an overnight one into two).");
  const days = ["1", "2", "3", "4", "5", "6", "7"].map((d) => (fd.get(`d${d}`) ? "1" : "0")).join("");
  if (days === "0000000") return fail("Choose at least one day.");
  const cta = link(field(fd, "cta_href"));
  if (cta === undefined) return fail("The button link must start with / or https://.");
  const style = ["glow", "pulse", "sweep"].includes(field(fd, "style")) ? field(fd, "style") : "glow";
  const vals = [label, days, s, e, field(fd, "headline").slice(0, 160) || null, field(fd, "offer").slice(0, 255) || null, field(fd, "cta_label").slice(0, 60) || null, cta ?? null, style, flag(fd, "enabled")];
  const clash = await one<{ id: number }>("SELECT id FROM sky_rush_windows WHERE label = ? AND id <> ?", [label, id]);
  if (clash) return fail("Another window already has that name.");
  const cols = "label = ?, days = ?, start_min = ?, end_min = ?, headline = ?, offer = ?, cta_label = ?, cta_href = ?, style = ?, enabled = ?";
  if (id) {
    const r = await exec(`UPDATE sky_rush_windows SET ${cols} WHERE id = ?`, [...vals, id]);
    if (!r.affectedRows) return fail("That window was not found.");
    await audit({ action: "rush.update", module: MOD, targetType: "rush", targetId: id, detail: label });
    return done("Rush window saved.");
  }
  const r = await exec(`INSERT INTO sky_rush_windows SET ${cols}, sort_order = 100`, vals);
  await audit({ action: "rush.create", module: MOD, targetType: "rush", targetId: r.insertId, detail: label });
  return done("Rush window added.");
}

export async function deleteRush(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "delete");
  const id = int(fd, "id");
  const r = await exec("DELETE FROM sky_rush_windows WHERE id = ?", [id]);
  if (!r.affectedRows) return fail("That window was not found.");
  await audit({ action: "rush.delete", module: MOD, targetType: "rush", targetId: id });
  return done("Rush window deleted.");
}
