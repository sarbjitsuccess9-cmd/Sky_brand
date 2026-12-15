import { getSession } from "@/lib/session";
import { claimedFor, couponsOn, mySavedCoupons } from "../core";
import { describeCoupon, type CouponKind, type CouponScope } from "../types";
import { CouponBox } from "./CouponBox";

const text = (c: { kind: string; value: number; max_discount: number | null; upgrade_plan: string | null }) => describeCoupon({ kind: c.kind as CouponKind, value: c.value, max_discount: c.max_discount, upgrade_plan: c.upgrade_plan });

/** Server wrapper: loads what this person already applied / was given, then renders the client box. Drop it next to any PayButton. */
export async function CouponPanel({ scope, refId, prefill, className, tone }: { scope: CouponScope; refId: string; prefill?: string; className?: string; tone?: "light" | "dark" }) {
  const s = await getSession();
  if (!s || !(await couponsOn())) return null;
  const who = { role: s.role, id: s.uid };
  const [saved, claimed] = await Promise.all([mySavedCoupons(who, scope, refId), claimedFor(who, scope)]);
  return (
    <CouponBox
      scope={scope}
      refId={refId}
      prefill={prefill}
      className={className}
      tone={tone}
      saved={saved.map((c) => ({ rid: c.rid, code: c.code, text: text(c) }))}
      claimed={claimed.map((c) => ({ code: c.code, title: c.title, text: text(c) }))}
    />
  );
}
