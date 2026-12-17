"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { allowShared } from "@/lib/rateLimit";
import { applyCode } from "./apply";
import { release } from "./core";
import { redeemLink } from "./links";

// Buyer-side actions. The browser sends a code and a scope+ref only — prices are always worked out on the server.
export type CouponResult = { ok: boolean; message: string };

export async function applyCouponAction(scope: string, ref: string, code: string): Promise<CouponResult> {
  const s = await getSession();
  if (!s) return { ok: false, message: "Please sign in to use a coupon." };
  if (!await allowShared(`coupon:${s.role}:${s.uid}`, 20, 10 * 60_000)) return { ok: false, message: "Please slow down and try again in a few minutes." };
  const r = await applyCode({ role: s.role, id: s.uid }, String(scope), String(ref).slice(0, 64), String(code).slice(0, 60));
  if (r.ok) {
    revalidatePath("/engine/billing", "layout");
    return { ok: true, message: r.message };
  }
  return { ok: false, message: r.error };
}

export async function removeCouponAction(redemptionId: number): Promise<CouponResult> {
  const s = await getSession();
  if (!s) return { ok: false, message: "Please sign in." };
  await release({ role: s.role, id: s.uid }, Number(redemptionId));
  revalidatePath("/engine/billing", "layout");
  return { ok: true, message: "Coupon removed." };
}

/** /c/<token> — "Claim this offer". Needs a signed-in member of the right kind; the link itself decides what they get. */
export async function redeemLinkAction(_prev: { error?: string } | undefined, fd: FormData): Promise<{ error?: string } | undefined> {
  const s = await getSession();
  const token = String(fd.get("token") ?? "");
  if (!s) redirect(`/login?as=business&next=${encodeURIComponent(`/c/${token}`)}`);
  if (!await allowShared(`link:${s.role}:${s.uid}`, 15, 10 * 60_000)) return { error: "Please wait a moment and try again." };
  const r = await redeemLink(token, { role: s.role, id: s.uid, email: s.email, name: s.name }, String(fd.get("plan") ?? "") || undefined);
  if (!r.ok) return { error: r.error };
  revalidatePath("/engine", "layout");
  redirect(`${r.redirect}${r.redirect.includes("?") ? "&" : "?"}welcome=${encodeURIComponent(r.message)}`);
}
