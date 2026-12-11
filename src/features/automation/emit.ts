import "server-only";

/**
 * EVENT CONTRACT — anything that happens in the platform calls `emitEvent`; the automation engine (workstream AU) matches it against
 * rules (notify, assign, AI reply, webhook, create task…). Fire-and-forget: it never throws and never blocks the caller.
 *   emitEvent("order.paid", { orderId, amount }, { role: "customer", id: 12 })
 * Event names are dotted lowercase: order.created, order.paid, chat.message, enquiry.created, enquiry.picked, lead.created,
 * user.registered, plan.purchased, document.submitted, support.request … Until AU lands this is a no-op.
 */
export type EventActor = { role: string; id: number } | null;
export async function emitEvent(_type: string, _payload: Record<string, unknown> = {}, _actor: EventActor = null): Promise<void> {
  return;
}
