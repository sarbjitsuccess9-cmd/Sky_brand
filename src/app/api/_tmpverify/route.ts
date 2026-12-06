import { NextResponse } from "next/server";
import { createPromotionAction } from "@/features/visibility/promo-actions";
import { startPayment, markPaid } from "@/features/payments/server";

export async function GET() {
  const a = await createPromotionAction({ targetType: "brand", targetId: 0, slot: "home_rail", scope: "state", scopeValue: "Maharashtra", days: 7 });
  let pay: unknown = null, paid: unknown = null;
  if (a.ok && a.promotionId && !a.active) {
    pay = await startPayment({ purpose: "promotion", refId: String(a.promotionId), amount: 1, description: "x" }, { role: "entrepreneur", id: 201, name: "Meera", email: "m@x.in" });
    const pid = (pay as { paymentId?: number }).paymentId;
    if (pid) paid = await markPaid(pid, null, "verify test");
  }
  return NextResponse.json({ a, pay, paid });
}
