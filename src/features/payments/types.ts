// Shared payment contract (implemented by the payments workstream in src/features/payments/*).
// Every paid thing creates one row in sky_payments; on success fulfil(purpose) runs the handler in ./handlers/<purpose>.ts.
export type PaymentPurpose =
  | "plan" // Business Engine subscription (refId = plan_id)
  | "expert_session" // consultant booking (refId = consultant_bookings.id)
  | "course" // Sky Academy (refId = course_enrollments.id)
  | "webinar" // a held seat at a paid webinar/event (refId = webinar_registrations.id)
  | "agent_setup" // ad-platform profile created by our agents, ₹150 + GST per platform (refId = request id)
  | "lead_pack" // lead impressions bought outside the plan (refId = pack/order id)
  | "automation_service" // Sky / partner automation service paid up-front (refId = service order id)
  | "warehouse" // warehousing booking (refId = booking id)
  | "mlm_order" // MLM shop order (refId = order_list.id)
  | "mlm_plan" // joining / upgrading an MLM plan (handler owned by the MLM workstream, src/features/payments/handlers/mlm_plan.ts)
  | "influencer_campaign" // brand pays the agreed creator fee into Sky's hold (refId = sky_influencer_engagements.id)
  | "subscription_cycle"
  | "promotion" // highlight / ad placement (refId = sky_promotions.id; handler creates sky_highlights)
  | "ad_wallet" // Sky Ads pre-paid wallet top-up (refId = sky_ad_topups.id; handler credits the wallet)
  | "pro_plan" // professional partner plan (refId = sky_pro_plans.plan_key; price set by the server from the plan)
  | "pro_credits" // extra enquiry credits for a professional (refId = sky_pro_credit_packs.pack_key)
  | "plan_renewal" // renewal of an expiring / ended Business Engine plan (refId = "<plan_id>:<monthly|halfyearly|yearly>"; price from the server, coupons applied here)
  | "test_payment"; // ₹1 self-test from Admin → Support → Payments (does nothing when paid) // Business Engine plan for a billing cycle (refId = "<plan_id>:<monthly|halfyearly|yearly>")

export type PayInput = {
  purpose: PaymentPurpose;
  refId: string;
  amount: number; // rupees before GST
  gstPercent?: number; // e.g. 18 → total = amount × 1.18
  description: string;
};

export type PayStart =
  | { ok: true; paymentId: number; mode: "razorpay"; keyId: string; orderId: string; amountPaise: number; name: string; description: string; prefill?: { name?: string; email?: string } }
  | { ok: true; paymentId: number; mode: "offline"; message: string; paid?: boolean } // no Razorpay keys: team calls to collect
  | { ok: false; error: string };

/** What a handler receives once its payment is paid. */
export type PaidPayment = { id: number; amount: number; payer_role: string; payer_id: number };

/**
 * Optional, but strongly recommended: export `quote` from your handler (src/features/payments/handlers/<purpose>.ts)
 *   export async function quote(refId: string, payer: { role: string; id: number }): Promise<Quote | null>
 * The server then sets the price itself and ignores PayInput.amount/gstPercent/description from the browser.
 * Return null to refuse (not found, not yours, already paid…). Without `quote`, the browser's amount is used and your
 * fulfil() must check payment.amount before granting anything.
 */
export type Quote = { amount: number; gstPercent?: number; description: string };
