"use server";

import { exec, one } from "@/lib/db";
import { field } from "@/lib/utils";
import { audit } from "@/features/admin/audit";
import { stateByCode, validateGstin, validatePan } from "@/features/invoicing/gst";
import type { ActionResult } from "@/features/admin/types";
import { actor, fail, int, ok } from "./common";

const P = "/admin/offices";

export async function saveCompany(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("offices", "edit");
  const id = int(fd, "id");
  const legal = field(fd, "legal_name").slice(0, 200);
  if (legal.length < 2) return fail("Enter the company's legal name.");
  const pan = field(fd, "pan").toUpperCase();
  if (pan) { const v = validatePan(pan); if (!v.ok) return fail(v.error ?? "PAN looks wrong."); }
  const vals = [legal, field(fd, "trade_name").slice(0, 160) || null, pan || null, field(fd, "cin").slice(0, 30) || null, field(fd, "address").slice(0, 400) || null, field(fd, "city").slice(0, 80) || null, field(fd, "state").slice(0, 80) || null, field(fd, "pincode").slice(0, 10) || null, field(fd, "email").slice(0, 160) || null, field(fd, "phone").slice(0, 30) || null];
  if (id) await exec("UPDATE sky_companies SET legal_name=?, trade_name=?, pan=?, cin=?, address=?, city=?, state=?, pincode=?, email=?, phone=?, is_active=? WHERE id=?", [...vals, field(fd, "inactive") ? 0 : 1, id]);
  else await exec("INSERT INTO sky_companies (legal_name, trade_name, pan, cin, address, city, state, pincode, email, phone) VALUES (?,?,?,?,?,?,?,?,?,?)", vals);
  await audit({ action: "company.save", module: "offices", targetType: "company", targetId: id || null, detail: legal });
  return ok("Company saved.", P);
}

export async function saveGstin(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("offices", "edit");
  const id = int(fd, "id");
  const company = int(fd, "company_id");
  if (!company) return fail("Choose the company.");
  const gstin = field(fd, "gstin").toUpperCase().replace(/\s/g, "");
  const v = validateGstin(gstin);
  if (!v.ok) return fail(v.error ?? "That GSTIN doesn't look right.");
  const dupe = await one("SELECT id FROM sky_company_gstins WHERE gstin = ? AND id <> ?", [gstin, id]);
  if (dupe) return fail("That GSTIN is already registered here.");
  const prefix = field(fd, "invoice_prefix").toUpperCase().replace(/[^A-Z0-9/-]/g, "").slice(0, 20) || "INV";
  const nextNo = Math.max(1, int(fd, "next_invoice_no") || 1);
  const fy = Math.max(1, Math.min(12, int(fd, "fy_start_month") || 4));
  const primary = field(fd, "is_primary") ? 1 : 0;
  if (primary) await exec("UPDATE sky_company_gstins SET is_primary = 0 WHERE company_id = ?", [company]);
  const state = stateByCode(v.stateCode)?.name ?? null;
  if (id) await exec("UPDATE sky_company_gstins SET company_id=?, gstin=?, state_code=?, state=?, trade_name=?, address=?, invoice_prefix=?, next_invoice_no=?, fy_start_month=?, is_primary=?, is_active=? WHERE id=?", [company, gstin, v.stateCode, state, field(fd, "trade_name").slice(0, 160) || null, field(fd, "address").slice(0, 400) || null, prefix, nextNo, fy, primary, field(fd, "inactive") ? 0 : 1, id]);
  else await exec("INSERT INTO sky_company_gstins (company_id, gstin, state_code, state, trade_name, address, invoice_prefix, next_invoice_no, fy_start_month, is_primary) VALUES (?,?,?,?,?,?,?,?,?,?)", [company, gstin, v.stateCode, state, field(fd, "trade_name").slice(0, 160) || null, field(fd, "address").slice(0, 400) || null, prefix, nextNo, fy, primary]);
  await audit({ action: "gstin.save", module: "offices", targetType: "gstin", targetId: id || gstin, detail: `${gstin} (${state}) series ${prefix}` });
  return ok(`GSTIN saved for ${state}. Invoices from it will number as ${prefix}/…`, P);
}

export async function deleteGstin(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("offices", "delete");
  const id = int(fd, "id");
  if (await one("SELECT id FROM sky_offices WHERE gstin_id = ? AND is_active = 1", [id])) return fail("An office still uses this GSTIN. Move it first.");
  await exec("UPDATE sky_company_gstins SET is_active = 0 WHERE id = ?", [id]);
  await audit({ action: "gstin.deactivate", module: "offices", targetType: "gstin", targetId: id });
  return ok("GSTIN switched off (kept for old invoices).", P);
}

export async function saveOffice(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  await actor("offices", "edit");
  const id = int(fd, "id");
  const name = field(fd, "name").slice(0, 160);
  const code = field(fd, "code").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
  const company = int(fd, "company_id");
  if (!name || !code || !company) return fail("An office needs a name, a short code and a company.");
  if (await one("SELECT id FROM sky_offices WHERE code = ? AND id <> ?", [code, id])) return fail("That office code is taken.");
  const vals = [company, code, name, field(fd, "city").slice(0, 80) || null, field(fd, "state").slice(0, 80) || null, field(fd, "address").slice(0, 400) || null, field(fd, "phone").slice(0, 30) || null, int(fd, "gstin_id") || null, field(fd, "is_hq") ? 1 : 0];
  if (id) await exec("UPDATE sky_offices SET company_id=?, code=?, name=?, city=?, state=?, address=?, phone=?, gstin_id=?, is_hq=?, is_active=? WHERE id=?", [...vals, field(fd, "inactive") ? 0 : 1, id]);
  else await exec("INSERT INTO sky_offices (company_id, code, name, city, state, address, phone, gstin_id, is_hq) VALUES (?,?,?,?,?,?,?,?,?)", vals);
  await audit({ action: "office.save", module: "offices", targetType: "office", targetId: id || code, detail: name });
  return ok("Office saved.", P);
}
