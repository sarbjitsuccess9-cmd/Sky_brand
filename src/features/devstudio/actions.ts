"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec, one, transaction } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { publicChanged } from "@/lib/publicCache";
import { slugify } from "@/lib/format";
import { field } from "@/lib/utils";
import type { ActionResult } from "@/features/admin/types";
import { PLAN_CHOICES, type DesignAsset } from "./types";
import { validateCode } from "./validate";

// Every action: permission first → validate → write (with a version row) → audit → refresh the cached public pages.
const MOD = "developer";
const ok = (message: string): ActionResult => ({ ok: true, message, ts: Date.now() });
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });

function refresh(key: string) {
  publicChanged("site"); // the style tag is in the root layout, so every page picks the change up
  try {
    if (key.startsWith("template.")) { revalidatePath("/stores"); revalidatePath("/store/[slug]", "page"); }
    revalidatePath("/login"); revalidatePath("/signup");
  } catch { /* outside a request */ }
  revalidatePath("/admin/developer", "layout");
}

const load = (key: string) => one<DesignAsset & { id: number }>("SELECT id, asset_key, kind, lang, default_code, current_code, is_paid, min_plan, status, version FROM sky_design_assets WHERE asset_key = ?", [key]);

/** A store design also lives in website_templates (that is what stores read): keep it in step. */
async function mirrorTemplate(key: string, code: string, paid: number, conn?: Parameters<typeof exec>[2]) {
  if (!key.startsWith("template.")) return;
  await exec("UPDATE website_templates SET config = ?, is_premium = ? WHERE slug = ?", [code, paid, key.slice("template.".length)], conn);
}

/** Save the code. `publish` = apply now; otherwise it is kept as a draft (history keeps both). */
export async function saveAssetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MOD, "edit");
  const key = field(fd, "key");
  const code = String(fd.get("code") ?? "");
  const publish = field(fd, "publish") === "1";
  const note = field(fd, "note").slice(0, 200);
  const a = await load(key);
  if (!a) return fail("That design item doesn't exist.");
  const err = validateCode(a.kind, a.lang, code);
  if (err) return fail(err);
  const paid = Number(a.is_paid);
  await transaction(async (conn) => {
    await exec("UPDATE sky_design_assets SET current_code = ?, status = ?, version = version + 1, updated_by = ?, updated_at = NOW() WHERE id = ?", [code, publish ? "live" : "draft", s.uid, a.id], conn);
    await exec("INSERT INTO sky_design_versions (asset_id, version, code, note, saved_by) VALUES (?,?,?,?,?)", [a.id, Number(a.version) + 1, code, note || (publish ? "Published" : "Draft"), s.uid], conn);
    if (publish) await mirrorTemplate(key, code, paid, conn);
  });
  await audit({ action: publish ? "design.publish" : "design.draft", module: MOD, targetType: "design", targetId: key, detail: note || key });
  refresh(key);
  return ok(publish ? "Published — it is live now." : "Saved as a draft. It is not on the site until you publish.");
}

/** One click back to the code that shipped with Sky Brand. */
export async function resetAssetAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MOD, "edit");
  const key = field(fd, "key");
  const a = await load(key);
  if (!a) return fail("That design item doesn't exist.");
  await transaction(async (conn) => {
    await exec("UPDATE sky_design_assets SET current_code = NULL, status = 'live', version = version + 1, updated_by = ?, updated_at = NOW() WHERE id = ?", [s.uid, a.id], conn);
    await exec("INSERT INTO sky_design_versions (asset_id, version, code, note, saved_by) VALUES (?,?,?,?,?)", [a.id, Number(a.version) + 1, a.default_code, "Reset to default", s.uid], conn);
    await mirrorTemplate(key, a.default_code, Number(a.is_paid), conn);
  });
  await audit({ action: "design.reset", module: MOD, targetType: "design", targetId: key, detail: "Back to the default design" });
  refresh(key);
  return ok("Back to the default design.");
}

/** Bring back an older saved version (it becomes the current code, as a draft you can publish). */
export async function restoreVersionAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MOD, "edit");
  const key = field(fd, "key");
  const versionId = Number.parseInt(field(fd, "version_id"), 10);
  const a = await load(key);
  const v = a ? await one<{ code: string; version: number }>("SELECT code, version FROM sky_design_versions WHERE id = ? AND asset_id = ?", [versionId, a.id]) : null;
  if (!a || !v) return fail("That version isn't available.");
  await exec("UPDATE sky_design_assets SET current_code = ?, status = 'draft', version = version + 1, updated_by = ?, updated_at = NOW() WHERE id = ?", [v.code, s.uid, a.id]);
  await exec("INSERT INTO sky_design_versions (asset_id, version, code, note, saved_by) VALUES (?,?,?,?,?)", [a.id, Number(a.version) + 1, v.code, `Restored version ${v.version}`, s.uid]);
  await audit({ action: "design.restore", module: MOD, targetType: "design", targetId: key, detail: `version ${v.version}` });
  refresh(key);
  return ok(`Version ${v.version} is loaded as a draft. Publish it to make it live.`);
}

/** Free or paid, and from which plan. */
export async function saveAccessAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const key = field(fd, "key");
  const a = await load(key);
  if (!a) return fail("That design item doesn't exist.");
  const paid = fd.get("is_paid") ? 1 : 0;
  const plan = field(fd, "min_plan");
  if (paid && plan && !(PLAN_CHOICES as readonly string[]).includes(plan)) return fail("Choose a plan from the list.");
  await exec("UPDATE sky_design_assets SET is_paid = ?, min_plan = ?, updated_at = NOW() WHERE id = ?", [paid, paid ? plan || "spark" : null, a.id]);
  if (key.startsWith("template.")) await exec("UPDATE website_templates SET is_premium = ? WHERE slug = ?", [paid, key.slice("template.".length)]);
  await audit({ action: "design.access", module: MOD, targetType: "design", targetId: key, detail: paid ? `paid from ${plan || "spark"}` : "free" });
  refresh(key);
  return ok(paid ? `Paid — available from the ${plan || "spark"} plan.` : "Free for everyone.");
}

/** Turn a store design on/off in the picker. */
export async function setTemplateActiveAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission(MOD, "edit");
  const key = field(fd, "key");
  if (!key.startsWith("template.")) return fail("Only store designs can be switched on or off.");
  const on = fd.get("active") ? 1 : 0;
  await exec("UPDATE website_templates SET is_active = ? WHERE slug = ?", [on, key.slice("template.".length)]);
  await audit({ action: "design.template_active", module: MOD, targetType: "design", targetId: key, detail: on ? "shown" : "hidden" });
  refresh(key);
  return ok(on ? "Shown in the design picker." : "Hidden from the design picker (stores that already use it keep it).");
}

/** A new, empty item of your own (CSS or JSON) — for snippets, new layouts and experiments. */
export async function createCustomAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requirePermission(MOD, "edit");
  const title = field(fd, "title").slice(0, 120);
  const lang = field(fd, "lang") === "css" ? "css" : "json";
  if (title.length < 3) return fail("Give it a name.");
  const key = `custom.${slugify(title).slice(0, 60)}`;
  if (await one("SELECT id FROM sky_design_assets WHERE asset_key = ?", [key])) return fail("You already have an item with that name.");
  const starter = lang === "css" ? "/* your CSS */\n" : "{\n  \n}";
  await exec("INSERT INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, audience, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?,NOW())", [key, "custom", title, field(fd, "description").slice(0, 400) || null, lang, starter, "site", s.uid]);
  await audit({ action: "design.create", module: MOD, targetType: "design", targetId: key, detail: title });
  revalidatePath("/admin/developer", "layout");
  redirect(`/admin/developer/${encodeURIComponent(key)}`);
}
