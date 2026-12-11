"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { slugify, toNumber } from "@/lib/format";
import { getSession } from "@/lib/session";
import { getSale } from "./queries";
import { saleFail, saleOk, type SaleResult } from "./result";
import { OWNER_COLUMN, parseCategoryIds, type SaleOwner } from "./types";
import { requirePermission } from "@/features/admin/access";

async function owner(): Promise<SaleOwner | null> {
  const s = await getSession();
  if (!s) return null;
  if (s.role === "entrepreneur" || s.role === "vendor") return { role: s.role, id: s.uid };
  if (s.role === "retailer") return { role: "retailer", id: s.uid };
  return null;
}

const join = z.object({ saleId: z.coerce.number().int().positive(), productId: z.coerce.number().int().positive(), salePrice: z.coerce.number().positive("Enter the sale price.").max(10_000_000) });

/** Opt one of my products into a sale. Rules: my own product, in the sale's categories, discount ≥ the sale's minimum. */
export async function joinSaleAction(_p: SaleResult, fd: FormData): Promise<SaleResult> {
  const me = await owner();
  if (!me) return saleFail("Please sign in again.");
  const parsed = join.safeParse({ saleId: fd.get("saleId"), productId: fd.get("productId"), salePrice: String(fd.get("salePrice") ?? "").replace(/[^0-9.]/g, "") });
  if (!parsed.success) return saleFail(parsed.error.issues[0]?.message ?? "Check the sale price.");
  const { saleId, productId, salePrice } = parsed.data;

  const sale = await getSale(saleId);
  if (!sale || sale.status !== "published" || new Date(sale.ends_at).getTime() < Date.now()) return saleFail("This sale isn't open for entries any more.");
  const col = OWNER_COLUMN[me.role];
  const p = await one<{ id: number; price: string; category_id: number | null }>(`SELECT id, price, category_id FROM product_list WHERE id = ? AND ${col} = ? AND delete_flag = 0 AND status = 1`, [productId, me.id]);
  if (!p) return saleFail("That product isn't yours, or it isn't live.");
  const cats = parseCategoryIds(sale.category_ids);
  if (cats.length && !(p.category_id && cats.includes(p.category_id))) return saleFail("This sale only takes products from its listed categories.");
  const price = toNumber(p.price);
  if (price <= 0) return saleFail("Set a price on the product first.");
  const off = ((price - salePrice) / price) * 100;
  if (salePrice >= price) return saleFail("The sale price must be lower than today's price.");
  if (off < sale.min_discount) return saleFail(`This sale needs at least ${sale.min_discount}% off — price it at ₹${Math.floor(price * (1 - sale.min_discount / 100))} or lower.`);

  const status = sale.auto_approve ? "approved" : "pending";
  await exec(
    `INSERT INTO sky_sale_entries (sale_id, product_id, owner_role, owner_id, sale_price, status) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE sale_price = VALUES(sale_price), status = VALUES(status), note = NULL`,
    [saleId, productId, me.role, me.id, salePrice.toFixed(2), status],
  );
  revalidatePath("/engine/sales");
  revalidatePath("/seller/sales");
  revalidatePath("/sales");
  return saleOk(status === "approved" ? "You're in the sale!" : "Sent for approval — we'll confirm shortly.");
}

export async function withdrawEntryAction(_p: SaleResult, fd: FormData): Promise<SaleResult> {
  const me = await owner();
  if (!me) return saleFail("Please sign in again.");
  const id = Number(fd.get("entryId"));
  if (!Number.isInteger(id)) return saleFail("Entry not found.");
  const r = await exec("DELETE FROM sky_sale_entries WHERE id = ? AND owner_role = ? AND owner_id = ?", [id, me.role, me.id]);
  revalidatePath("/engine/sales");
  revalidatePath("/seller/sales");
  revalidatePath("/sales");
  return r.affectedRows ? saleOk("Removed from the sale.") : saleFail("Entry not found.");
}

/* ── Admin ── */

type AdminResult = { ok: boolean; message: string; ts: number } | undefined;
const aok = (message: string): AdminResult => { revalidatePath("/admin/sales"); revalidatePath("/sales"); return { ok: true, message, ts: Date.now() }; };
const afail = (message: string): AdminResult => ({ ok: false, message, ts: Date.now() });

const saleForm = z.object({
  id: z.coerce.number().int().min(0).optional(),
  name: z.string().trim().min(3, "Give the sale a name.").max(160),
  tagline: z.string().trim().max(255).optional(),
  description: z.string().trim().max(2000).optional(),
  banner: z.string().trim().max(255).regex(/^(\/(uploads|media)\/[\w\-./]+|https:\/\/[^\s]+)?$/, "Banner must be an /uploads or /media path or an https link.").optional(),
  startsAt: z.string().min(8, "Pick a start time."),
  endsAt: z.string().min(8, "Pick an end time."),
  minDiscount: z.coerce.number().int().min(1).max(90),
  status: z.enum(["draft", "published", "archived"]),
});

export async function saveSaleAction(_p: AdminResult, fd: FormData): Promise<AdminResult> {
  await requirePermission("products", "edit");
  const parsed = saleForm.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return afail(parsed.error.issues[0]?.message ?? "Check the form.");
  const d = parsed.data;
  const start = new Date(d.startsAt);
  const end = new Date(d.endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return afail("The sale must end after it starts.");
  const cats = fd.getAll("categories").map(Number).filter((n) => Number.isInteger(n) && n > 0).join(",") || null;
  const vals = [d.name, d.tagline || null, d.description || null, d.banner || null, d.startsAt.replace("T", " ").slice(0, 19), d.endsAt.replace("T", " ").slice(0, 19), d.minDiscount, cats, fd.get("autoApprove") ? 1 : 0, d.status];
  if (d.id) {
    await exec("UPDATE sky_sales SET name = ?, tagline = ?, description = ?, banner_image = ?, starts_at = ?, ends_at = ?, min_discount = ?, category_ids = ?, auto_approve = ?, status = ? WHERE id = ?", [...vals, d.id]);
    return aok("Sale updated.");
  }
  let slug = slugify(d.name).slice(0, 60) || "sale";
  if (await one("SELECT id FROM sky_sales WHERE slug = ?", [slug])) slug = `${slug}-${Date.now().toString(36)}`;
  await exec("INSERT INTO sky_sales (name, tagline, description, banner_image, starts_at, ends_at, min_discount, category_ids, auto_approve, status, slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [...vals, slug]);
  return aok("Sale created.");
}

export async function reviewEntryAction(_p: AdminResult, fd: FormData): Promise<AdminResult> {
  await requirePermission("products", "edit");
  const id = Number(fd.get("entryId"));
  const status = String(fd.get("status"));
  if (!Number.isInteger(id) || !["approved", "rejected", "pending"].includes(status)) return afail("Pick approve or reject.");
  const note = String(fd.get("note") ?? "").trim().slice(0, 250) || null;
  const r = await exec("UPDATE sky_sale_entries SET status = ?, note = ? WHERE id = ?", [status, status === "rejected" ? note : null, id]);
  return r.affectedRows ? aok(status === "approved" ? "Approved." : status === "rejected" ? "Rejected." : "Moved back to pending.") : afail("Entry not found.");
}
