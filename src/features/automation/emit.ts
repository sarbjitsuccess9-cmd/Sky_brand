import "server-only";

/**
 * EVENT CONTRACT — anything that happens in the platform calls `emitEvent`; the automation engine (workstream AU) matches it against
 * rules (notify, assign, AI reply, webhook, create task…). Fire-and-forget: it never throws and never blocks the caller.
 *   emitEvent("order.paid", { orderId, amount, userRole: "customer", userId: 12 }, { role: "customer", id: 12 })
 * Event names are dotted lowercase: order.created, order.paid, chat.message, enquiry.created, enquiry.picked, lead.created,
 * user.registered, plan.purchased, document.submitted, support.request …
 * Payload convention: `userRole`/`userId` = the person the event is about (so rules can "notify the person it is about"),
 * `ownerRole`/`ownerId` = the business that receives it (storefront enquiry → the entrepreneur). Keep payloads small; no secrets.
 *
 * Implementation: the event is stored in `sky_auto_events` (≈ 1 INSERT, capped at 1.5 s), then matching rules run a moment later in the
 * background (engine.ts). If the tables are missing (migration 082 not applied) or the DB is down this silently does nothing.
 * Docs: docs/modules/automation.md
 */
export type EventActor = { role: string; id: number } | null;

const TYPE_RE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;

export async function emitEvent(type: string, payload: Record<string, unknown> = {}, actor: EventActor = null): Promise<void> {
  try {
    if (!TYPE_RE.test(type) || type.length > 80) return;
    const { recordEvent } = await import("./engine");
    await Promise.race([recordEvent(type, payload, actor), new Promise<void>((resolve) => setTimeout(resolve, 1500))]);
  } catch {
    /* automation must never break the action that caused the event */
  }
}
