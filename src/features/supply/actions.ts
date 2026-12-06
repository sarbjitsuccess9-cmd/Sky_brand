"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { slugify } from "@/lib/format";
import { planAtLeast } from "@/features/home/planRank";
import { currentMe, } from "./me";
import { connectionFor, listMessages } from "./queries";
import type { Me, Message } from "./types";
import { openBusinessThread, postMessage } from "@/features/messaging/service";

type Result = { ok?: boolean; error?: string; message?: string; id?: number; at?: number };
const ok = (message: string, id?: number): Result => ({ ok: true, message, id, at: Date.now() });
const fail = (error: string): Result => ({ ok: false, error, at: Date.now() });
const refresh = () => {
  revalidatePath("/engine/supply");
  revalidatePath("/seller/supply");
};
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Please check the form.";
const roleEnum = z.enum(["entrepreneur", "vendor", "retailer"]);

// ── Connections ─────────────────────────────────────────────────────────────────────────────
const ConnectIn = z.object({
  role: roleEnum,
  id: z.coerce.number().int().positive(),
  relation: z.enum(["supplier", "buyer", "service", "partner"]).default("supplier"),
  note: z.string().trim().max(500).optional().default(""),
});

export async function connectAction(input: z.input<typeof ConnectIn>): Promise<Result> {
  const me = await currentMe();
  const v = ConnectIn.safeParse(input);
  if (!v.success) return fail(first(v.error));
  const t = v.data;
  if (t.role === me.role && t.id === me.id) return fail("That's you.");
  const exists = await one<{ n: number }>(
    `SELECT 1 AS n FROM ${t.role === "entrepreneur" ? "eb_vendor_list" : t.role === "vendor" ? "vendor_list" : "b_vendor_list"} WHERE id = ?`,
    [t.id],
  );
  if (!exists) return fail("We couldn't find that business.");
  const dup = await one<{ id: number; status: string }>(
    "SELECT id, status FROM sky_supply_connections WHERE (from_role = ? AND from_id = ? AND to_role = ? AND to_id = ?) OR (from_role = ? AND from_id = ? AND to_role = ? AND to_id = ?)",
    [me.role, me.id, t.role, t.id, t.role, t.id, me.role, me.id],
  );
  if (dup) return fail(dup.status === "accepted" ? "You're already connected." : "There's already a request between you two — check Connections.");
  const r = await exec("INSERT INTO sky_supply_connections (from_role, from_id, to_role, to_id, relation, note) VALUES (?, ?, ?, ?, ?, ?)", [me.role, me.id, t.role, t.id, t.relation, t.note || null]);
  refresh();
  return ok("Request sent — they'll see it in Connections.", r.insertId);
}

export async function respondConnectionAction(id: number, decision: "accepted" | "declined"): Promise<Result> {
  const me = await currentMe();
  if (!["accepted", "declined"].includes(decision)) return fail("Choose accept or decline.");
  const c = await connectionFor(me, Number(id));
  if (!c || c.status !== "pending") return fail("This request is no longer open.");
  if (c.from_role === me.role && c.from_id === me.id) return fail("Only the business you asked can answer.");
  await exec("UPDATE sky_supply_connections SET status = ?, responded_at = NOW() WHERE id = ?", [decision, c.id]);
  refresh();
  return ok(decision === "accepted" ? "Connected — you can message each other now." : "Request declined.");
}

export async function loadThreadAction(connId: number): Promise<Message[]> {
  const me = await currentMe();
  const c = await connectionFor(me, Number(connId));
  if (!c) return [];
  // The connection chat is a recorded business thread (biz_threads, context supply:<connection>) — see src/features/messaging.
  await exec(
    "UPDATE biz_messages m JOIN biz_threads t ON t.id = m.thread_id SET m.read_at = NOW() WHERE t.context_type = 'supply' AND t.context_ref = ? AND m.read_at IS NULL AND NOT (m.sender_role = ? AND m.sender_id = ?)",
    [String(c.id), me.role, me.id],
  );
  return listMessages(me, c.id);
}

export async function sendMessageAction(connId: number, body: string): Promise<Result> {
  const me = await currentMe();
  const text = String(body ?? "").trim().slice(0, 2000);
  if (!text) return fail("Write a message first.");
  const c = await connectionFor(me, Number(connId));
  if (!c) return fail("Connection not found.");
  if (c.status === "declined") return fail("This request was declined.");
  const other = c.from_role === me.role && c.from_id === me.id ? { role: c.to_role, id: c.to_id } : { role: c.from_role, id: c.from_id };
  const th = await openBusinessThread({ me, target: other as never, contextType: "supply", contextRef: String(c.id), contextLabel: "Supply connection" });
  if (!th.ok) return fail(th.error);
  const r = await postMessage({ threadId: th.threadId, sender: me, body: text });
  if (!r.ok) return fail(r.error);
  return ok(r.notice ?? "Sent");
}

// ── Ratings ─────────────────────────────────────────────────────────────────────────────────
const RateIn = z.object({
  type: z.enum(["supplier", "service"]),
  role: z.string().max(20).default(""),
  id: z.coerce.number().int().positive(),
  stars: z.coerce.number().int().min(1, "Choose 1 to 5 stars.").max(5, "Choose 1 to 5 stars."),
  comment: z.string().trim().max(500).optional().default(""),
});

export async function rateAction(input: z.input<typeof RateIn>): Promise<Result> {
  const me = await currentMe();
  const v = RateIn.safeParse(input);
  if (!v.success) return fail(first(v.error));
  const t = v.data;
  if (t.type === "supplier") {
    if (!roleEnum.safeParse(t.role).success) return fail("Unknown business.");
    const linked = await one<{ n: number }>(
      "SELECT 1 AS n FROM sky_supply_connections WHERE status = 'accepted' AND ((from_role = ? AND from_id = ? AND to_role = ? AND to_id = ?) OR (from_role = ? AND from_id = ? AND to_role = ? AND to_id = ?))",
      [me.role, me.id, t.role, t.id, t.role, t.id, me.role, me.id],
    );
    if (!linked) return fail("You can rate a supplier once you're connected.");
    if (t.role === me.role && t.id === me.id) return fail("You can't rate yourself.");
  } else {
    t.role = "";
    const used = await one<{ n: number }>(
      `SELECT 1 AS n FROM sky_service_orders o JOIN sky_automation_services s ON s.id = o.service_id
       WHERE o.service_id = ? AND o.buyer_role = ? AND o.buyer_id = ? AND o.status <> 'cancelled' AND NOT (s.provider_type = 'member' AND s.provider_role = ? AND s.provider_id = ?)`,
      [t.id, me.role, me.id, me.role, me.id],
    );
    if (!used) return fail("Order the service first, then you can rate it.");
  }
  await exec(
    `INSERT INTO sky_ratings (target_type, target_role, target_id, rater_role, rater_id, stars, comment) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE stars = VALUES(stars), comment = VALUES(comment)`,
    [t.type, t.role, t.id, me.role, me.id, t.stars, t.comment || null],
  );
  refresh();
  return ok("Thanks — your rating is saved.");
}

// ── Pipelines (Ascend and above) ─────────────────────────────────────────────────────────────
function pipelineAccess(me: Me): Result | null {
  return planAtLeast(me.plan, "ascend") ? null : fail("The pipeline builder opens with the Ascend plan. Upgrade, or ask our team to build one with you.");
}

const DEFAULT_STEPS = [
  { kind: "supplier", label: "Supplier" },
  { kind: "warehouse", label: "Warehouse" },
  { kind: "me", label: "My business" },
  { kind: "channel", label: "Sales channel" },
  { kind: "customer", label: "Customer" },
] as const;

export async function createPipelineAction(name: string): Promise<Result> {
  const me = await currentMe();
  const denied = pipelineAccess(me);
  if (denied) return denied;
  const n = String(name ?? "").trim().slice(0, 120) || "My supply chain";
  const id = await transaction(async (conn) => {
    const r = await exec("INSERT INTO sky_pipelines (owner_role, owner_id, name) VALUES (?, ?, ?)", [me.role, me.id, n], conn);
    for (const [i, s] of DEFAULT_STEPS.entries()) await exec("INSERT INTO sky_pipeline_steps (pipeline_id, position, kind, label) VALUES (?, ?, ?, ?)", [r.insertId, i, s.kind, s.label], conn);
    return r.insertId;
  });
  refresh();
  return ok("Pipeline created — drag the steps into the order your goods travel.", id);
}

const StepIn = z.object({
  kind: z.enum(["supplier", "warehouse", "me", "channel", "customer", "automation"]),
  label: z.string().trim().min(1, "Give every step a name.").max(160),
  ref_type: z.string().max(30).nullable().optional(),
  ref_id: z.string().max(60).nullable().optional(),
  config: z.record(z.string(), z.unknown()).optional().default({}),
});
const SaveIn = z.object({
  id: z.coerce.number().int().positive(),
  name: z.string().trim().min(1, "Name your pipeline.").max(120),
  description: z.string().trim().max(500).optional().default(""),
  status: z.enum(["draft", "active", "paused"]),
  steps: z.array(StepIn).min(1, "Add at least one step.").max(30),
});

export async function savePipelineAction(input: z.input<typeof SaveIn>): Promise<Result> {
  const me = await currentMe();
  const denied = pipelineAccess(me);
  if (denied) return denied;
  const v = SaveIn.safeParse(input);
  if (!v.success) return fail(first(v.error));
  const d = v.data;
  const own = await one<{ id: number }>("SELECT id FROM sky_pipelines WHERE id = ? AND owner_role = ? AND owner_id = ?", [d.id, me.role, me.id]);
  if (!own) return fail("Pipeline not found.");
  await transaction(async (conn) => {
    await exec("UPDATE sky_pipelines SET name = ?, description = ?, status = ? WHERE id = ?", [d.name, d.description || null, d.status, d.id], conn);
    await exec("DELETE FROM sky_pipeline_steps WHERE pipeline_id = ?", [d.id], conn);
    for (const [i, s] of d.steps.entries()) {
      await exec("INSERT INTO sky_pipeline_steps (pipeline_id, position, kind, label, ref_type, ref_id, config) VALUES (?, ?, ?, ?, ?, ?, ?)", [d.id, i, s.kind, s.label, s.ref_type ?? null, s.ref_id ?? null, JSON.stringify(s.config ?? {})], conn);
    }
  });
  refresh();
  return ok("Pipeline saved.");
}

export async function deletePipelineAction(id: number): Promise<Result> {
  const me = await currentMe();
  const r = await exec("DELETE FROM sky_pipelines WHERE id = ? AND owner_role = ? AND owner_id = ?", [Number(id), me.role, me.id]);
  refresh();
  return r.affectedRows ? ok("Pipeline deleted.") : fail("Pipeline not found.");
}

const RuleIn = z.object({
  product_id: z.coerce.number().int().positive("Choose a product."),
  reorder_point: z.coerce.number().int().min(0, "Reorder point can't be negative.").max(1_000_000),
  reorder_qty: z.coerce.number().int().min(1, "Reorder quantity must be at least 1.").max(1_000_000),
  supplier_connection_id: z.coerce.number().int().positive().nullable().optional(),
});

export async function saveReorderRuleAction(input: z.input<typeof RuleIn>): Promise<Result> {
  const me = await currentMe();
  const denied = pipelineAccess(me);
  if (denied) return denied;
  const v = RuleIn.safeParse(input);
  if (!v.success) return fail(first(v.error));
  const d = v.data;
  const col = me.role === "entrepreneur" ? "eb_vendor_id" : me.role === "vendor" ? "vendor_id" : "b_vendor_id";
  const prod = await one<{ id: number }>(`SELECT id FROM product_list WHERE id = ? AND ${col} = ? AND delete_flag = 0`, [d.product_id, me.id]);
  if (!prod) return fail("That product isn't in your catalogue.");
  if (d.supplier_connection_id) {
    const c = await connectionFor(me, d.supplier_connection_id);
    if (!c || c.status !== "accepted") return fail("Pick a supplier you're connected with.");
  }
  await exec(
    `INSERT INTO sky_reorder_rules (owner_role, owner_id, product_id, reorder_point, reorder_qty, supplier_connection_id) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE reorder_point = VALUES(reorder_point), reorder_qty = VALUES(reorder_qty), supplier_connection_id = VALUES(supplier_connection_id), is_active = 1`,
    [me.role, me.id, d.product_id, d.reorder_point, d.reorder_qty, d.supplier_connection_id ?? null],
  );
  refresh();
  return ok("Reorder rule saved.");
}

export async function deleteReorderRuleAction(id: number): Promise<Result> {
  const me = await currentMe();
  await exec("DELETE FROM sky_reorder_rules WHERE id = ? AND owner_role = ? AND owner_id = ?", [Number(id), me.role, me.id]);
  refresh();
  return ok("Rule removed.");
}

// ── Automation services ─────────────────────────────────────────────────────────────────────
const ServiceIn = z.object({
  name: z.string().trim().min(3, "Give the service a name.").max(160),
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().max(2000).optional().default(""),
  price: z.coerce.number().positive("Set a price above ₹0.").max(10_000_000),
  unit: z.string().trim().min(1).max(40).default("one-time"),
  payment_timing: z.enum(["before", "after"]),
  turnaround: z.string().trim().max(60).optional().default(""),
});

export async function createServiceAction(input: z.input<typeof ServiceIn>): Promise<Result> {
  const me = await currentMe();
  const v = ServiceIn.safeParse(input);
  if (!v.success) return fail(first(v.error));
  const d = v.data;
  const slug = `${slugify(d.name) || "service"}-${me.role.slice(0, 1)}${me.id}-${Math.random().toString(36).slice(2, 6)}`;
  const r = await exec(
    `INSERT INTO sky_automation_services (slug, provider_type, provider_role, provider_id, name, category, description, price, unit, payment_timing, turnaround)
     VALUES (?, 'member', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [slug, me.role, me.id, d.name, d.category, d.description || null, d.price, d.unit, d.payment_timing, d.turnaround || null],
  );
  refresh();
  return ok("Your service is live in the catalogue.", r.insertId);
}

export async function toggleServiceAction(id: number): Promise<Result> {
  const me = await currentMe();
  const r = await exec("UPDATE sky_automation_services SET status = IF(status = 'live', 'hidden', 'live') WHERE id = ? AND provider_type = 'member' AND provider_role = ? AND provider_id = ?", [Number(id), me.role, me.id]);
  refresh();
  return r.affectedRows ? ok("Updated.") : fail("Service not found.");
}

const OrderIn = z.object({ service_id: z.coerce.number().int().positive(), qty: z.coerce.number().int().min(1).max(1000).default(1), brief: z.string().trim().max(2000).optional().default("") });

/**
 * Pay-after is allowed only for Sky Brand's own services AND buyers on Summit or above (and only when the service is set to "after").
 * Everything else is paid before the job starts — the order then waits for payment.
 */
export async function orderServiceAction(input: z.input<typeof OrderIn>): Promise<Result & { needsPayment?: boolean }> {
  const me = await currentMe();
  const v = OrderIn.safeParse(input);
  if (!v.success) return fail(first(v.error));
  const d = v.data;
  const s = await one<{ id: number; price: string; payment_timing: "before" | "after"; provider_type: string; provider_role: string | null; provider_id: number | null; name: string }>(
    "SELECT id, price, payment_timing, provider_type, provider_role, provider_id, name FROM sky_automation_services WHERE id = ? AND status = 'live'",
    [d.service_id],
  );
  if (!s) return fail("That service isn't available.");
  if (s.provider_type === "member" && s.provider_role === me.role && s.provider_id === me.id) return fail("That's your own service.");
  const after = s.payment_timing === "after" && s.provider_type === "sky" && planAtLeast(me.plan, "summit");
  const amount = Math.round(Number(s.price) * d.qty * 100) / 100;
  const r = await exec(
    `INSERT INTO sky_service_orders (service_id, buyer_role, buyer_id, qty, amount, payment_timing, payment_status, brief) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [s.id, me.role, me.id, d.qty, amount, after ? "after" : "before", after ? "pay_after" : "unpaid", d.brief || null],
  );
  refresh();
  return { ...ok(after ? `${s.name} requested — pay after the job is done.` : `${s.name} requested — pay now to start the job.`, r.insertId), needsPayment: !after };
}

export async function markServiceOrderPendingAction(id: number): Promise<Result> {
  const me = await currentMe();
  await exec("UPDATE sky_service_orders SET payment_status = 'pending' WHERE id = ? AND buyer_role = ? AND buyer_id = ? AND payment_status = 'unpaid'", [Number(id), me.role, me.id]);
  refresh();
  return ok("Noted — our team will call you to collect payment.");
}

export async function cancelServiceOrderAction(id: number): Promise<Result> {
  const me = await currentMe();
  const r = await exec("UPDATE sky_service_orders SET status = 'cancelled' WHERE id = ? AND buyer_role = ? AND buyer_id = ? AND status = 'requested' AND payment_status <> 'paid'", [Number(id), me.role, me.id]);
  refresh();
  return r.affectedRows ? ok("Order cancelled.") : fail("This order can't be cancelled any more.");
}

const FLOW: Record<string, string[]> = { requested: ["accepted", "cancelled"], accepted: ["in_progress", "cancelled"], in_progress: ["delivered"] };

/** A member who lists a service moves its orders along. (Sky's own services are handled by staff.) */
export async function updateServiceOrderStatusAction(id: number, status: string): Promise<Result> {
  const me = await currentMe();
  const o = await one<{ id: number; status: string; payment_timing: string; payment_status: string }>(
    `SELECT o.id, o.status, o.payment_timing, o.payment_status FROM sky_service_orders o JOIN sky_automation_services s ON s.id = o.service_id
     WHERE o.id = ? AND s.provider_type = 'member' AND s.provider_role = ? AND s.provider_id = ?`,
    [Number(id), me.role, me.id],
  );
  if (!o) return fail("Order not found.");
  if (!(FLOW[o.status] ?? []).includes(status)) return fail("That's not the next step for this order.");
  if (status === "accepted" && o.payment_timing === "before" && o.payment_status !== "paid") return fail("Wait for the buyer's payment before accepting — they pay before the job.");
  await exec("UPDATE sky_service_orders SET status = ? WHERE id = ?", [status, o.id]);
  refresh();
  return ok("Order updated.");
}

// ── Warehousing ─────────────────────────────────────────────────────────────────────────────
const BookIn = z.object({
  store_id: z.coerce.number().int().positive(),
  space_sqft: z.coerce.number().int().min(50, "Book at least 50 sq ft.").max(100_000),
  duration_months: z.coerce.number().int().min(1, "Choose at least 1 month.").max(36),
  goods_type: z.string().trim().min(2, "Tell us what you'll store.").max(120),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start date.").optional().or(z.literal("")),
  contact_phone: z.string().trim().regex(/^[0-9+\- ]{8,18}$/, "Enter a phone number we can call.").optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function bookWarehouseAction(input: z.input<typeof BookIn>): Promise<Result> {
  const me = await currentMe();
  const v = BookIn.safeParse(input);
  if (!v.success) return fail(first(v.error));
  const d = v.data;
  const store = await one<{ id: number; rate_per_sqft: string | null; capacity_sqft: number | null }>("SELECT id, rate_per_sqft, capacity_sqft FROM sky_stores WHERE id = ? AND is_active = 1", [d.store_id]);
  if (!store) return fail("That warehouse isn't available.");
  if (store.capacity_sqft && d.space_sqft > store.capacity_sqft) return fail(`This site has ${store.capacity_sqft} sq ft in total — ask for a smaller space or call us.`);
  const est = store.rate_per_sqft ? Math.round(Number(store.rate_per_sqft) * d.space_sqft * d.duration_months * 100) / 100 : null;
  const r = await exec(
    `INSERT INTO sky_warehouse_bookings (store_id, member_role, member_id, space_sqft, duration_months, goods_type, start_date, contact_phone, notes, est_amount)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [store.id, me.role, me.id, d.space_sqft, d.duration_months, d.goods_type, d.start_date || null, d.contact_phone || null, d.notes || null, est],
  );
  refresh();
  return ok("Request sent — the warehouse team will confirm space and call you.", r.insertId);
}

export async function markBookingPendingAction(id: number): Promise<Result> {
  const me = await currentMe();
  await exec("UPDATE sky_warehouse_bookings SET payment_status = 'pending' WHERE id = ? AND member_role = ? AND member_id = ? AND payment_status = 'unpaid'", [Number(id), me.role, me.id]);
  refresh();
  return ok("Noted — our team will call you to collect payment.");
}

export async function cancelBookingAction(id: number): Promise<Result> {
  const me = await currentMe();
  const r = await exec("UPDATE sky_warehouse_bookings SET status = 'cancelled' WHERE id = ? AND member_role = ? AND member_id = ? AND status IN ('requested','quoted') AND payment_status <> 'paid'", [Number(id), me.role, me.id]);
  refresh();
  return r.affectedRows ? ok("Booking cancelled.") : fail("This booking can't be cancelled any more.");
}
