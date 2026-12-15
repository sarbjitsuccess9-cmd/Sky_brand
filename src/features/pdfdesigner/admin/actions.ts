"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exec } from "@/lib/db";
import { requirePermission } from "@/features/admin/access";
import { audit } from "@/features/admin/audit";
import { clearFlagCache } from "@/features/admin/flags";
import type { ActionResult } from "@/features/admin/types";
import { field } from "@/lib/utils";
import { getStarter } from "../queries";
import { createStarter, duplicateStarter } from "./service";
import { PAGE_PRESETS } from "../types";

const done = (message: string): ActionResult => { revalidatePath("/admin/pdf"); return { ok: true, message, ts: Date.now() }; };
const fail = (message: string): ActionResult => ({ ok: false, message, ts: Date.now() });
const int = (fd: FormData, k: string) => { const n = Number(field(fd, k)); return Number.isFinite(n) ? Math.round(n) : NaN; };

export async function toggleDesignerAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pdf", "edit");
  const on = field(fd, "enabled") === "1";
  await exec("INSERT INTO sky_feature_flags (flag_key, label, description, enabled, scope, is_system) VALUES ('pdf_designer', 'PDF designer', 'Visual PDF template designer in the Business Engine and Seller Hub.', ?, 'global', 1) ON DUPLICATE KEY UPDATE enabled = VALUES(enabled)", [on ? 1 : 0]);
  clearFlagCache();
  await audit({ action: "pdf.switch", module: "pdf", targetType: "flag", targetId: "pdf_designer", detail: on ? "switched on" : "switched off" });
  return done(on ? "PDF designer is on for everyone." : "PDF designer is off. Saved designs are kept.");
}

export async function saveLimitsAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pdf", "edit");
  const tier = field(fd, "tier");
  const cols = { max_templates: [1, 5000], max_pages: [1, 300], max_assets: [1, 20000], max_upload_mb: [1, 10], max_pdf_pages: [1, 300], max_bulk_rows: [1, 1000] } as const;
  const vals: number[] = [];
  for (const [k, [lo, hi]] of Object.entries(cols)) {
    const n = int(fd, k);
    if (!Number.isFinite(n) || n < lo || n > hi) return fail(`${k.replace(/_/g, " ")} must be a whole number from ${lo} to ${hi}.`);
    vals.push(n);
  }
  const r = await exec("UPDATE pd_limits SET max_templates = ?, max_pages = ?, max_assets = ?, max_upload_mb = ?, max_pdf_pages = ?, max_bulk_rows = ? WHERE tier = ?", [...vals, tier]);
  if (!r.affectedRows) return fail("That plan was not found.");
  await audit({ action: "pdf.limits", module: "pdf", targetType: "pd_limits", targetId: tier, detail: `designs ${vals[0]}, pages ${vals[1]}, library ${vals[2]}, upload ${vals[3]} MB, pdf pages ${vals[4]}, bulk rows ${vals[5]}` });
  return done(`Limits for ${tier} saved.`);
}

export async function toggleFontAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pdf", "edit");
  const key = field(fd, "font_key");
  const on = field(fd, "active") === "1";
  const r = await exec("UPDATE pd_fonts SET active = ? WHERE font_key = ?", [on ? 1 : 0, key]);
  if (!r.affectedRows) return fail("That font was not found.");
  await audit({ action: "pdf.font", module: "pdf", targetType: "font", targetId: key, detail: on ? "enabled" : "disabled" });
  return done(on ? "Font is available in the editor." : "Font hidden from the editor (existing designs still use it).");
}

export async function saveStarterAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pdf", "edit");
  const id = int(fd, "id");
  const s = await getStarter(id);
  if (!s) return fail("That starter template was not found.");
  const title = field(fd, "title").slice(0, 160);
  if (!title) return fail("Give the starter a name.");
  await exec("UPDATE pd_starters SET title = ?, category = ?, description = ?, sort_order = ?, active = ? WHERE id = ?", [title, field(fd, "category").slice(0, 40) || "general", field(fd, "description").slice(0, 300) || null, Number.isFinite(int(fd, "sort_order")) ? int(fd, "sort_order") : 100, field(fd, "active") === "1" ? 1 : 0, id]);
  await audit({ action: "pdf.starter.update", module: "pdf", targetType: "starter", targetId: id, detail: title });
  return done("Starter saved.");
}

export async function deleteStarterAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await requirePermission("pdf", "delete");
  const id = int(fd, "id");
  const s = await getStarter(id);
  if (!s) return fail("That starter template was not found.");
  await exec("UPDATE pd_starters SET deleted_at = NOW(), active = 0 WHERE id = ?", [id]);
  await audit({ action: "pdf.starter.delete", module: "pdf", targetType: "starter", targetId: id, detail: s.title });
  return done("Starter removed. Designs people already made from it are untouched.");
}

export async function duplicateStarterAction(fd: FormData) {
  await requirePermission("pdf", "edit");
  const nid = await duplicateStarter(int(fd, "id"));
  if (!nid) redirect("/admin/pdf?tab=starters");
  await audit({ action: "pdf.starter.create", module: "pdf", targetType: "starter", targetId: nid, detail: "duplicated" });
  redirect(`/admin/pdf/starter/${nid}`);
}

export async function newStarterAction(fd: FormData) {
  await requirePermission("pdf", "edit");
  const title = field(fd, "title").slice(0, 160) || "New starter";
  const p = PAGE_PRESETS.find((x) => x.key === field(fd, "size")) ?? PAGE_PRESETS[0]!;
  const nid = await createStarter(title, p.w, p.h, p.kind ?? "document");
  await audit({ action: "pdf.starter.create", module: "pdf", targetType: "starter", targetId: nid, detail: title });
  redirect(`/admin/pdf/starter/${nid}`);
}
