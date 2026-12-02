// Shared payment contract (implemented by the payments workstream in src/features/payments/*).
// Every paid thing creates one row in sky_payments; on success fulfil(purpose) runs the handler in ./handlers/<purpose>.ts.
export type PaymentPurpose =
  | "plan" // Business Engine subscription (refId = plan_id)
  | "expert_session" // consultant booking (refId = consultant_bookings.id)
  | "course" // Sky Academy (refId = course_enrollments.id)
  | "agent_setup" // ad-platform profile created by our agents, ₹150 + GST per platform (refId = request id)
  | "lead_pack" // lead impressions bought outside the plan (refId = pack/order id)
  | "automation_service" // Sky / partner automation service paid up-front (refId = service order id)
  | "warehouse" // warehousing booking (refId = booking id)
  | "mlm_order"; // MLM shop order (refId = order_list.id)

export type PayInput = {
  purpose: PaymentPurpose;
  refId: string;
  amount: number; // rupees before GST
  gstPercent?: number; // e.g. 18 → total = amount × 1.18
  description: string;
};

export type PayStart =
  | { ok: true; paymentId: number; mode: "razorpay"; keyId: string; orderId: string; amountPaise: number; name: string; description: string; prefill?: { name?: string; email?: string } }
  | { ok: true; paymentId: number; mode: "offline"; message: string } // no Razorpay keys: team calls to collect
  | { ok: false; error: string };
