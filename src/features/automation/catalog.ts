// Client-safe catalogue for the automation builder: known events (with sample payloads), condition operators, action parameter schemas.
// No server imports here — the rule builder UI runs in the browser. Server implementations live in registry.ts.

export type EventDef = { type: string; label: string; group: string; sample: Record<string, unknown>; help?: string };

/** Payload convention: `userRole`/`userId` = the person the event is about, `ownerRole`/`ownerId` = the business that receives it. */
export const EVENT_CATALOG: EventDef[] = [
  { type: "order.created", label: "Order placed", group: "Orders", sample: { orderId: 101, code: "SKY-10001", total: 2499, payment: "razorpay", userRole: "customer", userId: 12 } },
  { type: "order.paid", label: "Order paid", group: "Orders", sample: { orderId: 101, code: "SKY-10001", total: 2499, userRole: "customer", userId: 12 } },
  { type: "order.status", label: "Order status changed", group: "Orders", sample: { orderId: 101, code: "SKY-10001", status: 3, statusLabel: "Shipped", userRole: "customer", userId: 12 } },
  { type: "payment.paid", label: "Payment received", group: "Payments", sample: { paymentId: 55, purpose: "plan", amount: 2999, userRole: "entrepreneur", userId: 5 } },
  { type: "payment.failed", label: "Payment failed", group: "Payments", sample: { paymentId: 56, purpose: "plan", amount: 2999, userRole: "entrepreneur", userId: 5 } },
  { type: "payment.offline_requested", label: "Offline payment requested", group: "Payments", sample: { paymentId: 57, purpose: "plan", amount: 2999, userRole: "entrepreneur", userId: 5 } },
  { type: "plan.purchased", label: "Plan purchased", group: "Plans", sample: { plan: "ignite", amount: 2999, paymentId: 55, userRole: "entrepreneur", userId: 5 } },
  { type: "plan.changed", label: "Plan changed by staff", group: "Plans", sample: { entrepreneurId: 5, plan: "ascend", by: "staff" } },
  { type: "plan.extended", label: "Trial / plan extended", group: "Plans", sample: { entrepreneurId: 5, days: 30 } },
  { type: "user.registered", label: "New registration", group: "People", sample: { userRole: "customer", userId: 77, name: "Rhea", source: "email" } },
  { type: "chat.started", label: "Chat started", group: "Support", sample: { threadId: 12, topic: "billing", team: "billing", guest: false, userRole: "customer", userId: 12 } },
  { type: "chat.message", label: "Customer chat message", group: "Support", sample: { threadId: 12, messageId: 301, topic: "billing", team: "billing", guest: false, preview: "How do I change my plan?", userRole: "customer", userId: 12 } },
  { type: "chat.unanswered", label: "Chat waiting for a reply", group: "Support", sample: { threadId: 12, waitingMinutes: 7, team: "billing", assignedStaff: 1 }, help: "Raised by the scheduler when a customer message has had no staff reply." },
  { type: "callback.requested", label: "Call-back requested", group: "Support", sample: { requestId: 9, topic: "plan", kind: "callback", roleKey: "support", name: "Asha", userRole: "customer", userId: 12 } },
  { type: "request.created", label: "Support / contact request", group: "Support", sample: { requestId: 10, topic: "documentation", kind: "request_form", roleKey: "documentation_ca", name: "Asha", userRole: "entrepreneur", userId: 5 } },
  { type: "request.overdue", label: "Request past its SLA", group: "Support", sample: { requestId: 10, topic: "documentation", assignedStaff: 3, overdueMinutes: 90 } },
  { type: "support.request", label: "Request filed by staff desk", group: "Support", sample: { requestId: 11, role: "customer", id: 12, kind: "callback", topic: "plan" } },
  { type: "enquiry.created", label: "Storefront enquiry", group: "Leads", sample: { enquiryId: 8, kind: "quote", name: "Kiran", ownerRole: "entrepreneur", ownerId: 5 } },
  { type: "enquiry.stale", label: "Enquiry waiting too long", group: "Leads", sample: { enquiryId: 8, ownerRole: "entrepreneur", ownerId: 5, waitingHours: 30 }, help: "Raised by the scheduler." },
  { type: "lead.created", label: "New partner lead", group: "Leads", sample: { leadId: 4, interest: "franchise", name: "Vikram" } },
  { type: "lead.stage_changed", label: "Lead moved stage", group: "Leads", sample: { leadId: 4, name: "Vikram", from: "new", to: "qualified", kind: "open", assignedStaff: 1 } },
  { type: "lead.assigned", label: "Lead given to staff", group: "Leads", sample: { leadId: 4, name: "Vikram", assignedStaff: 1, how: "rule" } },
  { type: "lead.sla_breached", label: "Lead waiting past its reply time", group: "Leads", sample: { leadId: 4, name: "Vikram", assignedStaff: 1 }, help: "Raised by the lead sweep." },
  { type: "enquiry.posted", label: "Enquiry posted (enquiry engine)", group: "Leads", sample: { enquiryId: 3, code: "ENQ-4K2P9", category: "gst", city: "Pune", offered: 4 } },
  { type: "enquiry.offered", label: "Enquiry offered to a partner", group: "Leads", sample: { enquiryId: 3, code: "ENQ-4K2P9", partnerRole: "pro", partnerId: 7 } },
  { type: "enquiry.picked", label: "Partner picked an enquiry", group: "Leads", sample: { enquiryId: 3, code: "ENQ-4K2P9", partnerRole: "pro", partnerId: 7, userRole: "customer", userId: 12 } },
  { type: "enquiry.released", label: "Partner released an enquiry", group: "Leads", sample: { enquiryId: 3, code: "ENQ-4K2P9", partnerRole: "pro", partnerId: 7 } },
  { type: "document.case_created", label: "Document case opened", group: "Documents", sample: { caseId: 5, code: "DC-2K7M1", type: "GST registration", userRole: "entrepreneur", userId: 5 } },
  { type: "document.case_status", label: "Document case changed status", group: "Documents", sample: { caseId: 5, code: "DC-2K7M1", status: "filing", userRole: "entrepreneur", userId: 5 } },
  { type: "document.submitted", label: "Document submitted", group: "Documents", sample: { registrationId: 6, type: "GST registration", userRole: "entrepreneur", userId: 5 } },
  { type: "document.stale", label: "Document waiting for review", group: "Documents", sample: { registrationId: 6, type: "GST registration", waitingHours: 52 }, help: "Raised by the scheduler." },
  { type: "digest.daily", label: "Daily digest (scheduler)", group: "Scheduler", sample: { date: "2026-12-11", orders: 14, signups: 9, enquiries: 6, openChats: 3, pendingDocs: 4 } },
  { type: "notification.broadcast.sent", label: "Broadcast sent", group: "System", sample: { broadcastId: 3, sent: 120, title: "Diwali sale" } },
  { type: "notification.staff_sent", label: "Staff sent a notification", group: "System", sample: { role: "customer", id: 12 } },
];

export const EVENT_GROUPS = [...new Set(EVENT_CATALOG.map((e) => e.group))];
export const eventDef = (type: string) => EVENT_CATALOG.find((e) => e.type === type);

export type Op = { key: string; label: string; needsValue: boolean };
export const OPS: Op[] = [
  { key: "eq", label: "is", needsValue: true },
  { key: "neq", label: "is not", needsValue: true },
  { key: "gt", label: "is more than", needsValue: true },
  { key: "gte", label: "is at least", needsValue: true },
  { key: "lt", label: "is less than", needsValue: true },
  { key: "lte", label: "is at most", needsValue: true },
  { key: "contains", label: "contains", needsValue: true },
  { key: "not_contains", label: "does not contain", needsValue: true },
  { key: "starts_with", label: "starts with", needsValue: true },
  { key: "in", label: "is one of (comma list)", needsValue: true },
  { key: "exists", label: "is present", needsValue: false },
  { key: "not_exists", label: "is missing", needsValue: false },
  { key: "regex", label: "matches pattern", needsValue: true },
];

export type Condition = { field: string; op: string; value?: string };
export type ConditionSet = { match: "all" | "any"; rules: Condition[] };
export type ActionDef = { type: string; params: Record<string, unknown> };

export const FIELD_HINTS = ["type", "payload.", "actor.role", "actor.id", "time.hour", "time.weekday"];

export type ParamField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "select" | "number" | "endpoint" | "bool";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
  showIf?: { key: string; in: string[] };
};
export type ActionSchema = { type: string; label: string; icon: string; description: string; fields: ParamField[]; testable: boolean };

const TOPIC_OPTS = ["account", "orders", "payments", "messages", "support", "leads", "plans", "documents", "reviews", "stock", "learning", "webinars", "funding", "influencers", "network", "offers", "general"].map((t) => ({ value: t, label: t }));
const ROLE_KEYS = ["support", "billing", "documentation_ca", "sales", "marketplace_onboarding", "mlm_support", "loan_desk", "legal", "tax_gst", "warehouse", "motivator", "influencer_manager", "admin_ops"].map((t) => ({ value: t, label: t.replace(/_/g, " ") }));
const RECIPIENTS = [
  { value: "subject", label: "The person it is about (customer, member…)" },
  { value: "owner", label: "The business that received it (owner)" },
  { value: "actor", label: "The person who did it" },
  { value: "assigned", label: "Staff chosen by an earlier 'assign' step" },
  { value: "staff_all", label: "All Sky staff" },
  { value: "staff_role", label: "Staff holding a contact role…" },
  { value: "staff_id", label: "One staff member (id)…" },
];

export const ACTION_SCHEMAS: ActionSchema[] = [
  {
    type: "notify", label: "Send a notification", icon: "bell", testable: true,
    description: "Bell, push and e-mail through the notification centre (member preferences apply).",
    fields: [
      { key: "to", label: "Send to", type: "select", options: RECIPIENTS, required: true },
      { key: "to_value", label: "Role key / staff id", type: "text", placeholder: "support  or  7", showIf: { key: "to", in: ["staff_role", "staff_id"] } },
      { key: "topic", label: "Topic", type: "select", options: TOPIC_OPTS },
      { key: "title", label: "Title", type: "text", required: true, placeholder: "New enquiry from {{payload.name}}" },
      { key: "body", label: "Message", type: "textarea", placeholder: "Use {{payload.x}} to insert event data." },
      { key: "link", label: "Link (path on this site)", type: "text", placeholder: "/admin/support" },
      { key: "template", label: "Or use a notification template key", type: "text", placeholder: "account.welcome", hint: "Optional. Then the template's wording replaces the title and message." },
    ],
  },
  {
    type: "create_task", label: "Create a staff task", icon: "check", testable: true,
    description: "Adds a follow-up to Automation → Tasks, optionally due in a few hours.",
    fields: [
      { key: "title", label: "Task", type: "text", required: true, placeholder: "Call back {{payload.name}}" },
      { key: "body", label: "Details", type: "textarea" },
      { key: "link", label: "Link", type: "text", placeholder: "/admin/support?view=requests" },
      { key: "priority", label: "Priority", type: "select", options: [{ value: "low", label: "Low" }, { value: "normal", label: "Normal" }, { value: "high", label: "High" }] },
      { key: "due_hours", label: "Due in (hours)", type: "number", placeholder: "4" },
    ],
  },
  {
    type: "assign_to_staff", label: "Assign to a staff member", icon: "user", testable: true,
    description: "Picks a person (round-robin, least busy or fixed) and gives them the task or request. Later steps can notify 'assigned staff'.",
    fields: [
      { key: "strategy", label: "How", type: "select", required: true, options: [{ value: "round_robin", label: "Round-robin" }, { value: "least_busy", label: "Least busy" }, { value: "specific", label: "A specific person" }] },
      { key: "role_key", label: "From staff with contact role", type: "select", options: [{ value: "", label: "Any active staff" }, ...ROLE_KEYS] },
      { key: "staff_id", label: "Staff id", type: "number", showIf: { key: "strategy", in: ["specific"] } },
      { key: "target", label: "Give it to", type: "select", options: [{ value: "task", label: "The task created above" }, { value: "request", label: "The request in the event (payload.requestId)" }, { value: "none", label: "Nothing — just remember who" }] },
    ],
  },
  {
    type: "send_email", label: "Send an e-mail", icon: "mail", testable: true,
    description: "Through the configured e-mail service. Without keys it is skipped (and shown as skipped).",
    fields: [
      { key: "to", label: "Send to", type: "select", options: RECIPIENTS.filter((r) => ["subject", "owner", "actor", "assigned", "staff_all"].includes(r.value)).concat([{ value: "address", label: "A fixed address…" }]), required: true },
      { key: "to_value", label: "E-mail address", type: "text", showIf: { key: "to", in: ["address"] } },
      { key: "subject", label: "Subject", type: "text", required: true },
      { key: "body", label: "Message", type: "textarea", required: true },
    ],
  },
  {
    type: "webhook", label: "Call a webhook", icon: "webhook", testable: true,
    description: "Signed POST to one of your webhook endpoints, with automatic retries (Webhooks tab).",
    fields: [
      { key: "endpoint_id", label: "Endpoint", type: "endpoint", required: true },
      { key: "mode", label: "Body", type: "select", options: [{ value: "event", label: "The event (type, payload, time)" }, { value: "custom", label: "Custom JSON below" }] },
      { key: "custom", label: "Custom JSON", type: "textarea", placeholder: '{"order": "{{payload.code}}"}', showIf: { key: "mode", in: ["custom"] } },
    ],
  },
  {
    type: "add_tag", label: "Add a tag", icon: "tag", testable: true,
    description: "Marks a person, chat, request, order or enquiry so staff can filter on it.",
    fields: [
      { key: "entity", label: "Tag", type: "select", required: true, options: [{ value: "subject", label: "The person it is about" }, { value: "chat", label: "The chat (payload.threadId)" }, { value: "request", label: "The request (payload.requestId)" }, { value: "order", label: "The order (payload.orderId)" }, { value: "enquiry", label: "The enquiry (payload.enquiryId)" }] },
      { key: "tag", label: "Tag text", type: "text", required: true, placeholder: "vip" },
    ],
  },
  {
    type: "set_field", label: "Set a field", icon: "edit", testable: true,
    description: "Changes one safe field on a record from the event.",
    fields: [
      { key: "target", label: "Field", type: "select", required: true, options: [
        { value: "request.status", label: "Request status (in_progress / done / cancelled)" },
        { value: "chat.team", label: "Chat team (team key)" },
        { value: "chat.topic", label: "Chat topic" },
        { value: "task.priority", label: "Task priority (low / normal / high)" },
        { value: "enquiry.status", label: "Enquiry status (new / contacted / closed)" },
        { value: "lead.status", label: "Partner lead status (new / contacted / closed)" },
      ] },
      { key: "value", label: "New value", type: "text", required: true },
    ],
  },
  {
    type: "ai_reply", label: "AI reply (draft or auto)", icon: "sparkles", testable: true,
    description: "For chat messages and requests: writes a draft for staff, or — only when the AI auto-reply switch is on — answers simple FAQ questions and hands over to a person when unsure. Does nothing while AI is off.",
    fields: [
      { key: "mode", label: "Mode", type: "select", required: true, options: [{ value: "draft", label: "Draft for staff (a person sends)" }, { value: "auto", label: "Auto-reply FAQ questions (needs switch)" }] },
      { key: "min_confidence", label: "Auto-reply only above confidence (0–1)", type: "number", placeholder: "0.8", showIf: { key: "mode", in: ["auto"] } },
    ],
  },
  {
    type: "ai_classify", label: "AI: classify the message", icon: "sparkles", testable: true,
    description: "Labels the text (e.g. billing / technical / sales / urgent) and tags the chat or request. Does nothing while AI is off.",
    fields: [
      { key: "labels", label: "Allowed labels (comma list)", type: "text", required: true, placeholder: "billing, technical, sales, urgent, other" },
      { key: "text_field", label: "Text to read", type: "text", placeholder: "payload.preview" },
    ],
  },
  {
    type: "delay", label: "Wait, then continue", icon: "clock", testable: false,
    description: "Pauses this rule; the steps after it run later (scheduler resumes them).",
    fields: [{ key: "minutes", label: "Wait (minutes)", type: "number", required: true, placeholder: "30" }],
  },
];
export const actionSchema = (type: string) => ACTION_SCHEMAS.find((a) => a.type === type);

export type RuleRow = {
  id: number; rule_key: string | null; name: string; description: string | null; enabled: number; event_pattern: string;
  conditions: string | null; actions: string; priority: number; once_key: string | null; max_per_hour: number | null; is_system: number;
  run_count: number; last_run_at: string | null; updated_at: string;
};
