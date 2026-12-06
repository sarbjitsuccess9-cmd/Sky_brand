"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { getSession } from "@/lib/session";
import { activatePromotion, ownsTarget, quotePromotion, type Owner } from "./promo";

export type PromoResult = { ok: boolean; error?: string; promotionId?: number; payable?: number; active?: boolean; message?: string };

const Input = z.object({
  targetType: z.enum(["brand", "product"]),
  targetId: z.coerce.number().int().min(0),
  slot: z.string().trim().min(1).max(40),
  scope: z.enum(["global", "category", "state", "city", "country"]),
  scopeValue: z.string().trim().max(80).default(""),
  days: z.coerce.number().int().min(1).max(365),
});

async function owner(): Promise<Owner | null> {
  const s = await getSession();
  return s && (s.role === "entrepreneur" || s.role === "vendor" || s.role === "retailer") ? { role: s.role, id: s.uid } : null;
}

/** Creates the campaign (unpaid). Fully free (plan days) campaigns go live at once; otherwise pay with <PayButton purpose="promotion"/>. */
export async function createPromotionAction(input: unknown): Promise<PromoResult> {
  const o = await owner();
  if (!o) return { ok: false, error: "Please sign in as a business or seller." };
  const v = Input.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Check your choices." };
  const d = v.data;
  const targetId = d.targetType === "brand" ? o.id : d.targetId;
  if (!(await ownsTarget(o, { targetType: d.targetType, targetId }))) return { ok: false, error: "You can only promote your own listings." };
  const q = await quotePromotion(o, { targetType: d.targetType, targetId, slot: d.slot, scope: d.scope, scopeValue: d.scope === "global" ? "" : d.scopeValue, days: d.days });
  if (!q.ok) return { ok: false, error: q.error };
  const dup = await one<{ id: number }>("SELECT id FROM sky_promotions WHERE owner_role = ? AND owner_id = ? AND target_type = ? AND target_id = ? AND slot = ? AND scope = ? AND scope_value = ? AND days = ? AND status = 'pending_payment' ORDER BY id DESC LIMIT 1", [o.role, o.id, d.targetType, targetId, d.slot, d.scope, d.scope === "global" ? "" : d.scopeValue, d.days]);
  const id = dup
    ? dup.id
    : (await exec(
        `INSERT INTO sky_promotions (owner_role, owner_id, target_type, target_id, slot, scope, scope_value, days, free_days, price_per_day, amount, gst_percent, weight)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 18, ?)`,
        [o.role, o.id, d.targetType, targetId, d.slot, d.scope, d.scope === "global" ? "" : d.scopeValue, d.days, q.freeDays, q.perDay, q.payable, q.price.weight],
      )).insertId;
  if (dup) await exec("UPDATE sky_promotions SET free_days = ?, amount = ?, price_per_day = ? WHERE id = ?", [q.freeDays, q.payable, q.perDay, id]);
  revalidatePath("/engine/promote");
  revalidatePath("/seller/promote");
  if (q.payable <= 0) {
    await activatePromotion(id, null);
    return { ok: true, promotionId: id, payable: 0, active: true, message: "You're live — covered by your plan's free highlight days." };
  }
  return { ok: true, promotionId: id, payable: q.payable, active: false };
}

export async function cancelPromotionAction(id: number): Promise<PromoResult> {
  const o = await owner();
  if (!o) return { ok: false, error: "Please sign in." };
  const r = await exec("UPDATE sky_promotions SET status = 'cancelled' WHERE id = ? AND owner_role = ? AND owner_id = ? AND status = 'pending_payment'", [Number(id), o.role, o.id]);
  revalidatePath("/engine/promote");
  revalidatePath("/seller/promote");
  return r.affectedRows ? { ok: true, message: "Campaign cancelled." } : { ok: false, error: "This campaign can't be cancelled." };
}
