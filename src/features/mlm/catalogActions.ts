"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { checkCoupon, createLeaderCoupon, redeemCoupon } from "./coupons";

// Member actions for services, franchise / inventory and leader coupons. Prices always come from the DB, never from the form.
export type CatState = { ok?: boolean; error?: string; message?: string; payRef?: string; amount?: number; title?: string } | undefined;

const phone = z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number");

export async function requestServiceAction(_p: CatState, fd: FormData): Promise<CatState> {
  const s = await requireRole("network", "/network/services");
  const v = z.object({ id: z.coerce.number().int().positive(), phone, note: z.string().trim().max(500).optional(), coupon: z.string().trim().max(40).optional() }).safeParse({
    id: fd.get("id"), phone: fd.get("phone"), note: fd.get("note") ?? undefined, coupon: fd.get("coupon") ?? undefined,
  });
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the form." };
  const svc = await one<{ id: number; name: string; price: string | null }>("SELECT id, name, price FROM mlm_services WHERE id = ? AND is_active = 1", [v.data.id]);
  if (!svc) return { error: "That service isn't available." };
  const price = svc.price == null ? 0 : Number(svc.price);
  try {
    const id = await transaction(async (conn) => {
      let discount = 0;
      let couponId: number | null = null;
      if (price > 0 && v.data.coupon) {
        const c = await checkCoupon(v.data.coupon, s.uid, "services", price, conn);
        if (!c.ok) throw new Error(`COUPON:${c.error}`);
        discount = c.discount;
        couponId = c.coupon.id;
      }
      const amount = Math.max(0, price - discount);
      const { insertId } = await exec(
        "INSERT INTO mlm_service_requests (member_id, service_id, phone, note, amount, coupon_code, discount, status, payment_status) VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?)",
        [s.uid, svc.id, v.data.phone, v.data.note || null, amount, couponId ? v.data.coupon!.toUpperCase() : null, discount, price > 0 ? "pending" : "none"],
        conn,
      );
      if (couponId) await redeemCoupon(conn, couponId, s.uid, `service:${insertId}`, discount);
      return { insertId, amount };
    });
    revalidatePath("/network/services");
    return price > 0
      ? { ok: true, message: `${svc.name} requested — pay to start.`, payRef: `s${id.insertId}`, amount: id.amount, title: svc.name }
      : { ok: true, message: `${svc.name} requested — our team will call you with a quote.` };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("COUPON:")) return { error: e.message.slice(7) };
    throw e;
  }
}

export async function orderFranchiseAction(_p: CatState, fd: FormData): Promise<CatState> {
  const s = await requireRole("network", "/network/franchise");
  const v = z.object({
    kind: z.enum(["model", "inventory"]), id: z.coerce.number().int().positive(), qty: z.coerce.number().int().min(1).max(50).default(1), phone,
    address: z.string().trim().min(6, "Add the address").max(300), city: z.string().trim().min(2).max(80), state: z.string().trim().min(2).max(60),
    coupon: z.string().trim().max(40).optional(),
  }).safeParse({
    kind: fd.get("kind"), id: fd.get("id"), qty: fd.get("qty") || 1, phone: fd.get("phone"), address: fd.get("address"), city: fd.get("city"), state: fd.get("state"), coupon: fd.get("coupon") ?? undefined,
  });
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the form." };
  const d = v.data;
  const item =
    d.kind === "model"
      ? await one<{ title: string; price: string }>("SELECT name AS title, investment AS price FROM mlm_franchise_models WHERE id = ? AND is_active = 1", [d.id])
      : await one<{ title: string; price: string }>("SELECT name AS title, price FROM mlm_inventory_packs WHERE id = ? AND is_active = 1", [d.id]);
  if (!item) return { error: "That option isn't available." };
  const qty = d.kind === "model" ? 1 : d.qty;
  const subtotal = Number(item.price) * qty;
  try {
    const out = await transaction(async (conn) => {
      let discount = 0;
      let couponId: number | null = null;
      if (d.coupon) {
        const c = await checkCoupon(d.coupon, s.uid, "franchise", subtotal, conn);
        if (!c.ok) throw new Error(`COUPON:${c.error}`);
        discount = c.discount;
        couponId = c.coupon.id;
      }
      const amount = Math.round((subtotal - discount) * 100) / 100;
      const { insertId } = await exec(
        `INSERT INTO mlm_franchise_orders (member_id, kind, ref_id, title, qty, amount, coupon_code, discount, phone, address, city, state)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [s.uid, d.kind, d.id, item.title, qty, amount, couponId ? d.coupon!.toUpperCase() : null, discount, d.phone, d.address, d.city, d.state],
        conn,
      );
      if (couponId) await redeemCoupon(conn, couponId, s.uid, `franchise:${insertId}`, discount);
      return { insertId, amount };
    });
    revalidatePath("/network/franchise");
    return { ok: true, message: "Request placed — complete the payment to confirm it.", payRef: `f${out.insertId}`, amount: out.amount, title: item.title };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("COUPON:")) return { error: e.message.slice(7) };
    throw e;
  }
}

export async function createLeaderCouponAction(_p: CatState, fd: FormData): Promise<CatState> {
  const s = await requireRole("network", "/network/coupons");
  const v = z.object({
    suffix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,12}$/, "Name it with 3–12 letters or numbers"),
    percent: z.coerce.number().positive("Enter a percent"), minOrder: z.coerce.number().min(0).max(1_000_000).default(0),
    days: z.coerce.number().int().min(1).max(90), usageLimit: z.coerce.number().int().min(1).max(500),
    applies: z.array(z.enum(["products", "services", "franchise"])).min(1, "Choose what it works on"),
  }).safeParse({ suffix: fd.get("suffix"), percent: fd.get("percent"), minOrder: fd.get("minOrder") || 0, days: fd.get("days"), usageLimit: fd.get("usageLimit"), applies: fd.getAll("applies") });
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the form." };
  const r = await createLeaderCoupon(s.uid, v.data);
  revalidatePath("/network/coupons");
  return r.ok ? { ok: true, message: r.message } : { error: r.message };
}

export async function toggleLeaderCouponAction(fd: FormData) {
  const s = await requireRole("network", "/network/coupons");
  const id = Number(fd.get("id"));
  if (Number.isInteger(id) && id > 0) await exec("UPDATE mlm_coupons SET is_active = 1 - is_active WHERE id = ? AND issuer_member_id = ? AND issued_by = 'leader'", [id, s.uid]);
  revalidatePath("/network/coupons");
}
