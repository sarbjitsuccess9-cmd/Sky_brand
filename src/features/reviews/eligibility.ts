import "server-only";
import { one } from "@/lib/db";
import type { Session } from "@/lib/session";
import type { TargetRef } from "./types";

// Who may review what. Verified only: the reviewer must have a delivered order / completed course / finished session.
export type Eligibility = { ok: true; refType: string; refId: number } | { ok: false; reason: string };

const brandOwned = (role: string | undefined) =>
  role === "retailer" ? "p.b_vendor_id = ?" : role === "entrepreneur" ? "p.eb_vendor_id = ?" : role === "vendor" ? "p.vendor_id = ? AND p.eb_vendor_id IS NULL AND p.b_vendor_id IS NULL" : "p.eb_vendor_id IS NULL AND p.b_vendor_id IS NULL AND COALESCE(p.vendor_id, 0) = 0 AND ? = ?";

export async function canReview(ref: TargetRef, who: Pick<Session, "role" | "uid">): Promise<Eligibility> {
  const no = (reason: string): Eligibility => ({ ok: false, reason });
  if (ref.type === "business" && who.role === ref.role && who.uid === ref.id) return no("You can't review your own business.");
  if (ref.type === "product" && who.role !== "customer") return no("Only shoppers who received this product can review it.");
  if (ref.type === "business" && who.role !== "customer") return no("Only customers who ordered from this business can review it.");

  if (ref.type === "product") {
    const o = await one<{ id: number }>("SELECT o.id FROM order_list o JOIN order_items oi ON oi.order_id = o.id WHERE o.client_id = ? AND o.status = 4 AND oi.product_id = ? ORDER BY o.id DESC LIMIT 1", [who.uid, ref.id]);
    return o ? { ok: true, refType: "order", refId: Number(o.id) } : no("You can review this once your order has been delivered.");
  }
  if (ref.type === "business") {
    const bind = ref.role === "sky" ? [0, 0] : [ref.id];
    const o = await one<{ id: number }>(`SELECT o.id FROM order_list o JOIN order_items oi ON oi.order_id = o.id JOIN product_list p ON p.id = oi.product_id WHERE o.client_id = ? AND o.status = 4 AND ${brandOwned(ref.role)} ORDER BY o.id DESC LIMIT 1`, [who.uid, ...bind]);
    return o ? { ok: true, refType: "order", refId: Number(o.id) } : no("You can review a business after an order from them is delivered.");
  }
  if (ref.type === "course") {
    const e = await one<{ id: number }>("SELECT id FROM course_enrollments WHERE user_role = ? AND user_id = ? AND tutorial_id = ? AND status = 'completed' LIMIT 1", [who.role, who.uid, ref.id]);
    return e ? { ok: true, refType: "enrolment", refId: Number(e.id) } : no("Finish the course to leave a review.");
  }
  if (ref.type === "consultant") {
    const b = await one<{ id: number }>("SELECT id FROM consultant_bookings WHERE user_role = ? AND user_id = ? AND consultant_id = ? AND status = 'done' LIMIT 1", [who.role, who.uid, ref.id]);
    return b ? { ok: true, refType: "booking", refId: Number(b.id) } : no("You can review an expert after your session is done.");
  }
  if (ref.type === "service") {
    const r = await one<{ id: number }>("SELECT id FROM sky_service_requests WHERE id = ? AND requester_role = ? AND requester_id = ? AND status = 'done'", [ref.id, who.role, who.uid]);
    return r ? { ok: true, refType: "request", refId: Number(r.id) } : no("You can review a service once it's done.");
  }
  const w = await one<{ id: number }>("SELECT id FROM webinar_registrations WHERE webinar_id = ? AND user_role = ? AND user_id = ? AND attended = 1 LIMIT 1", [ref.id, who.role, who.uid]).catch(() => null);
  return w ? { ok: true, refType: "event", refId: Number(w.id) } : no("You can review a webinar after you've attended it.");
}

/** May this signed-in user reply to reviews of this target as the business? (Admins always may.) */
export async function ownsTarget(ref: TargetRef, who: Pick<Session, "role" | "uid">): Promise<boolean> {
  if (who.role === "admin") return true;
  if (ref.type === "business") return who.role === ref.role && who.uid === ref.id;
  if (ref.type === "product") {
    const p = await one<{ eb: number | null; b: number | null; v: number | null }>("SELECT eb_vendor_id AS eb, b_vendor_id AS b, vendor_id AS v FROM product_list WHERE id = ?", [ref.id]);
    if (!p) return false;
    return (who.role === "entrepreneur" && p.eb === who.uid && !p.b) || (who.role === "retailer" && p.b === who.uid) || (who.role === "vendor" && p.v === who.uid && !p.eb && !p.b);
  }
  if (ref.type === "consultant") {
    const c = await one<{ id: number }>("SELECT id FROM consultants WHERE id = ? AND owner_role = ? AND owner_id = ?", [ref.id, who.role, who.uid]);
    return !!c;
  }
  return false;
}
