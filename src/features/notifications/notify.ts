import "server-only";
import { one, query } from "@/lib/db";
import { deliver, type DeliverResult, type NotifyInput, type NotifyTarget } from "./core";
import { renderTemplate } from "./templates";
import { activeStaffSql } from "@/features/admin/staff/legacy";

/**
 * NOTIFICATION CONTRACT — one call tells any user of any panel (customer, entrepreneur, vendor, retailer, network, franchise, pro, admin):
 *   await notify({ to: { role: "customer", id: 12 }, topic: "orders", title: "Your order shipped", body: "…", link: "/account/orders/SKY1" })
 * Implemented by workstream NT behind this signature: writes the member's inbox (bell + /…/notifications in every panel), then pushes /
 * e-mails / WhatsApp / SMS according to topic defaults, the member's own preferences, quiet hours, digest and admin kill switches,
 * and logs each delivery. New optional fields only (kind, dedupe, once, importance, channels). Never throws.
 * Docs: docs/modules/notifications.md
 */
export type { NotifyInput, NotifyTarget } from "./core";

export async function notify(n: NotifyInput): Promise<void> {
  try {
    await deliver(n);
  } catch {
    /* notifications must never break the action that caused them */
  }
}

/** Same as notify() but returns delivery counts (admin tools, tests). */
export async function notifyDetailed(n: NotifyInput): Promise<DeliverResult> {
  return deliver(n);
}

type Vars = Record<string, string | number | null | undefined>;
type Extra = Partial<Pick<NotifyInput, "kind" | "dedupe" | "once" | "importance" | "channels" | "link" | "topic">>;

/**
 * Send a message from a template key (see templates.ts). Wording comes from the member's language (falls back to English) and any
 * override staff saved in Admin → Notifications → Templates; a disabled template sends nothing. Never throws.
 */
export async function notifyTemplate(key: string, to: NotifyTarget | NotifyTarget[], vars: Vars = {}, extra: Extra = {}): Promise<void> {
  try {
    for (const t of Array.isArray(to) ? to : [to]) {
      const lang = (await one<{ lang: string }>("SELECT lang FROM sky_notification_user WHERE user_role = ? AND user_id = ?", [t.role, t.id]).catch(() => null))?.lang ?? "en";
      const r = await renderTemplate(key, vars, lang);
      if (!r || !r.enabled) continue;
      await deliver({ to: t, topic: extra.topic ?? r.topic, title: r.title, body: r.body, link: extra.link || r.link, kind: extra.kind, dedupe: extra.dedupe, once: extra.once, importance: extra.importance, channels: extra.channels, templateKey: key, emailSubject: r.subject });
    }
  } catch {
    /* never throws */
  }
}

/** All active Sky staff (optionally only those whose role can see a module — wired by RB's access layer later). */
export async function staffTargets(): Promise<NotifyTarget[]> {
  const rows = await query<{ id: number }>(`SELECT id FROM users WHERE ${activeStaffSql("")}`).catch(() => []);
  return rows.map((r) => ({ role: "admin", id: r.id }));
}
/** Tell the Sky team (e.g. a new enquiry, an offline payment to confirm). */
export async function notifyStaff(n: Omit<NotifyInput, "to">): Promise<void> {
  try {
    await deliver({ ...n, to: await staffTargets() });
  } catch {
    /* never throws */
  }
}
