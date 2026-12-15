// Client-safe shapes + constants for notifications (no server imports). Docs: docs/modules/notifications.md

/** Every topic a notification can have. Rows live in sky_notification_topics (labels, defaults, kill switches). */
export const TOPICS = ["account", "orders", "payments", "messages", "support", "leads", "plans", "documents", "reviews", "stock", "learning", "webinars", "funding", "influencers", "network", "offers", "general"] as const;
export type NotifyTopic = (typeof TOPICS)[number];
export const isTopic = (t: unknown): t is NotifyTopic => typeof t === "string" && (TOPICS as readonly string[]).includes(t);

/** Channels besides the inbox (the inbox is always written). WhatsApp / SMS have an adapter interface but no provider yet. */
export const CHANNELS = ["push", "email", "whatsapp", "sms"] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABEL: Record<Channel, string> = { push: "Phone & browser push", email: "E-mail", whatsapp: "WhatsApp", sms: "SMS" };

/** Panels the shared bell / inbox is mounted in. */
export type Panel = "site" | "engine" | "seller" | "network" | "franchise" | "pro" | "admin";

/** Where each role's full inbox page lives. */
export function inboxPath(role: string): string {
  switch (role) {
    case "entrepreneur": return "/engine/notifications";
    case "vendor": case "retailer": return "/seller/notifications";
    case "network": return "/network/notifications";
    case "franchise": return "/franchise/notifications";
    case "pro": return "/pro/notifications";
    case "admin": return "/admin/notifications";
    default: return "/account/notifications";
  }
}
export function panelForRole(role: string): Panel {
  return role === "entrepreneur" ? "engine" : role === "vendor" || role === "retailer" ? "seller" : role === "network" ? "network" : role === "franchise" ? "franchise" : role === "pro" ? "pro" : role === "admin" ? "admin" : "site";
}

export type NotificationItem = {
  id: number;
  topic: string;
  kind: string | null;
  title: string;
  body: string;
  link: string;
  read: boolean;
  count: number;
  important: boolean;
  created_at: string;
};

/** One line of the unified Inbox: a notification, a recorded-chat thread or a support conversation. */
export type InboxEntry = {
  key: string;
  source: "notification" | "chat" | "support";
  topic: string;
  title: string;
  body: string;
  link: string;
  unread: number; // 0 = read
  at: string;
  notificationId?: number;
  important?: boolean;
};

export type SegmentFilter = {
  roles: string[];
  plans?: string[];
  states?: string[];
  /** Only people who signed in during the last N days. */
  activeWithinDays?: number;
  /** Only people who did NOT sign in during the last N days (win-back). */
  inactiveDays?: number;
};

/** Roles that can receive notifications, with the label shown to staff. */
export const AUDIENCE_ROLES: { role: string; label: string }[] = [
  { role: "customer", label: "Customers (shoppers)" },
  { role: "entrepreneur", label: "Entrepreneurs (Business Engine)" },
  { role: "vendor", label: "B2B sellers" },
  { role: "retailer", label: "Retail sellers" },
  { role: "network", label: "Network members" },
  { role: "franchise", label: "Franchise owners" },
  { role: "pro", label: "Professional partners" },
  { role: "admin", label: "Sky staff" },
];
