import "server-only";
import { query } from "@/lib/db";
import type { NotifyTopic } from "./types";

/**
 * English default wording for every message the platform sends. Staff can override any key (and add languages) in
 * Admin → Notifications → Templates; an override row in sky_notification_templates wins, `is_enabled = 0` mutes that message.
 * Variables are written {{like_this}}; missing variables become empty text.
 */
export type TemplateDef = { key: string; topic: NotifyTopic; title: string; body: string; link: string; description: string; vars: string[] };

const T = (key: string, topic: NotifyTopic, title: string, body: string, link: string, description: string, vars: string[]): TemplateDef => ({ key, topic, title, body, link, description, vars });

export const TEMPLATE_DEFAULTS: TemplateDef[] = [
  T("order.placed", "orders", "Order {{code}} placed", "We've received your order of ₹{{total}}. We'll let you know as it moves.", "/account/orders/{{code}}", "Customer places an order.", ["code", "total"]),
  T("order.confirmed", "orders", "Order {{code}} is confirmed", "The seller is getting it ready.", "/account/orders/{{code}}", "Order moves to Confirmed.", ["code"]),
  T("order.packed", "orders", "Order {{code}} is packed", "It will be handed to the courier soon.", "/account/orders/{{code}}", "Order moves to Packed.", ["code"]),
  T("order.shipped", "orders", "Order {{code}} is on its way", "Your parcel has left the seller.{{tracking_line}}", "/account/orders/{{code}}", "Order moves to Shipped.", ["code", "tracking_line"]),
  T("order.delivered", "orders", "Order {{code}} was delivered", "Enjoying it? A quick review helps other shoppers.", "/account/orders/{{code}}", "Order moves to Delivered.", ["code"]),
  T("order.cancelled", "orders", "Order {{code}} was cancelled", "If you paid online, your refund is on its way.", "/account/orders/{{code}}", "Order is cancelled.", ["code"]),
  T("order.returned", "orders", "Order {{code}} was returned", "We'll update you when the refund is processed.", "/account/orders/{{code}}", "Order is marked returned.", ["code"]),
  T("order.new_seller", "orders", "New order {{code}}", "{{items}} item{{plural}} · ₹{{amount}} · ship to {{place}}", "{{link}}", "A seller / business receives an order.", ["code", "items", "plural", "amount", "place", "link"]),
  T("payment.success", "payments", "Payment received", "₹{{amount}} for {{what}}. Thank you!", "{{link}}", "Any online payment is confirmed.", ["amount", "what", "link"]),
  T("payment.failed", "payments", "Payment didn't go through", "₹{{amount}} for {{what}} wasn't completed. You can try again from the same page.", "{{link}}", "The gateway reports a failed payment.", ["amount", "what", "link"]),
  T("support.reply", "support", "Sky support replied", "{{preview}}", "{{link}}", "Staff answer a live chat.", ["preview", "link"]),
  T("support.team_message", "support", "Message from the Sky team", "{{preview}}", "/engine/team", "Staff write to an entrepreneur in Team & chat.", ["preview"]),
  T("chat.message", "messages", "New message from {{from}}", "{{preview}}", "{{link}}", "Someone writes in a recorded business chat.", ["from", "preview", "link"]),
  T("enquiry.received", "leads", "New enquiry from {{name}}", "{{what}}", "{{link}}", "A visitor sends an enquiry to a storefront.", ["name", "what", "link"]),
  T("document.status", "documents", "Your {{doc}} {{verb}}", "{{detail}}", "/engine/documents", "Staff change the status of a registration document.", ["doc", "verb", "detail"]),
  T("review.received", "reviews", "New {{rating}}-star review", "{{preview}}", "{{link}}", "A review is posted for a business / product.", ["rating", "preview", "link"]),
  T("review.reply", "reviews", "{{from}} replied to your review", "{{preview}}", "{{link}}", "A business replies to a review.", ["from", "preview", "link"]),
  T("stock.low", "stock", "{{name}} is low on stock", "{{left}} left — restock to stay visible in search.", "{{link}}", "Stock falls to the low-stock level.", ["name", "left", "link"]),
  T("plan.expiring", "plans", "Your {{plan}} plan ends {{when}}", "Renew now to keep your storefront and tools running — your remaining days carry over.", "/engine/billing/renew", "Reminder 3 days and 1 day before a plan ends.", ["plan", "when"]),
  T("plan.expired", "plans", "Your {{plan}} plan has ended", "Renew to switch your tools back on — your data is safe.", "/engine/billing/renew", "Plan end date has passed.", ["plan"]),
  T("plan.lapsed", "plans", "Your {{plan}} plan has been paused", "We've moved you to {{to}} until you renew. Your data is safe — renewing takes a minute.", "/engine/billing/renew", "Plan ended and the grace period is over (auto-downgrade).", ["plan", "to"]),
  T("plan.granted", "plans", "{{plan}} is on for {{duration}}", "Enjoy it until {{until}}. We'll remind you before it ends.", "/engine/billing", "A plan was granted by a link, coupon or Sky staff.", ["plan", "duration", "until"]),
  T("plan.grant_extended", "plans", "{{plan}} access extended", "Good news — it now runs until {{until}} (+{{days}} days).", "/engine/billing", "Staff extend a grant or plan by some days.", ["plan", "days", "until"]),
  T("plan.grant_over", "plans", "Your {{plan}} access has ended", "You're back on your earlier plan. Renew any time to get {{plan}} again.", "/engine/billing/renew", "A revert-type grant ended.", ["plan"]),
  T("plan.restored", "plans", "{{plan}} is back on", "Sky Brand switched your plan back on for {{days}} days.", "/engine/billing", "Staff restore a lapsed plan.", ["plan", "days"]),
  T("webinar.reminder", "webinars", "{{title}} starts {{when}}", "Your ticket is ready — tap to open it.", "{{link}}", "Reminder 24 h and 1 h before a webinar for registered members.", ["title", "when", "link"]),
  T("course.certificate", "learning", "Your certificate is ready", "You completed {{course}}. Share it with the world.", "{{link}}", "A learner completes a course.", ["course", "link"]),
  T("loan.status", "funding", "Your loan application is {{status}}", "{{detail}}", "{{link}}", "Staff change a loan application status.", ["status", "detail", "link"]),
  T("influencer.decision", "influencers", "Your creator application is {{status}}", "{{detail}}", "/creator", "Staff approve or reject a creator.", ["status", "detail"]),
  T("account.welcome", "account", "Welcome to Sky Brand, {{name}}", "Take a minute to finish your profile — it unlocks everything.", "{{link}}", "New registration (used by automation rules).", ["name", "link"]),
  // Sky Ads (KA)
  T("ad.submitted", "general", "Ad waiting for review: {{name}}", "{{advertiser}} sent “{{name}}” for {{slot}}.", "/admin/ads?tab=review", "An advertiser submits a campaign (sent to staff).", ["name", "advertiser", "slot"]),
  T("ad.approved", "general", "Your ad “{{name}}” is approved", "{{detail}}", "{{link}}", "Staff approve a campaign.", ["name", "detail", "link"]),
  T("ad.rejected", "general", "Your ad “{{name}}” needs changes", "{{reason}} Edit it and send it again — it only takes a minute.", "{{link}}", "Staff do not approve a campaign.", ["name", "reason", "link"]),
  T("ad.paused", "general", "Your ad “{{name}}” was paused", "{{reason}}", "{{link}}", "Staff pause a running campaign.", ["name", "reason", "link"]),
  T("ad.budget_used", "general", "Your ad “{{name}}” used its full budget", "{{spent}} was spent. Start a new campaign any time — your best ads are worth running again.", "{{link}}", "A campaign reaches its total budget.", ["name", "spent", "link"]),
  T("ad.wallet_low", "payments", "Your ad wallet is running low", "{{balance}} left. Top up so your ads keep showing.", "{{link}}", "Wallet falls under the low-balance amount.", ["balance", "link"]),
  T("ad.wallet_empty", "payments", "Your ads are paused — wallet is empty", "Top up your ad wallet and your ads resume by themselves.", "{{link}}", "Wallet reaches zero while campaigns run.", ["name", "link"]),
  T("ad.topup", "payments", "Ad wallet topped up", "{{amount}} added to your ad wallet. Receipt {{receipt}}.", "{{link}}", "A wallet top-up is paid.", ["amount", "receipt", "link"]),
  T("ad.refund", "payments", "Ad wallet refund {{status}}", "{{detail}}", "{{link}}", "Staff decide a refund of unused wallet balance.", ["status", "detail", "link"]),
  T("ad.fraud", "general", "Ad flagged: {{name}}", "{{detail}}", "/admin/ads?tab=fraud", "Suspicious ad activity is detected (sent to staff).", ["name", "detail"]),
  // Professional partners (PR)
  T("pro.applied", "documents", "New partner application: {{name}}", "{{type}} in {{city}} wants to join. Check the papers and verify them.", "/admin/pros?tab=applications", "A professional applies (sent to staff).", ["name", "type", "city"]),
  T("pro.verified", "documents", "You're verified, {{name}}", "Your profile is live and you can pick enquiries now.", "/pro/leads", "Staff verify a professional.", ["name"]),
  T("pro.rejected", "documents", "About your partner application", "{{reason}} You can fix this and write to us at /support.", "/pro/profile", "Staff do not approve a professional.", ["reason"]),
  T("pro.suspended", "account", "Your partner account is paused", "{{reason}}", "/pro", "Staff pause a professional.", ["reason"]),
  T("pro.lead_offered", "leads", "New {{category}} enquiry in {{city}}", "{{first_name}} needs help. Pick it to start the chat.", "/pro/leads", "An enquiry is offered to a professional.", ["category", "city", "first_name"]),
  T("pro.lead_picked", "leads", "You picked {{first_name}}'s enquiry", "Say hello in the recorded chat. {{credits}} credit(s) used.", "{{link}}", "A professional picks an enquiry.", ["first_name", "credits", "link"]),
  T("pro.client_matched", "leads", "{{pro}} will help with your enquiry", "Your professional picked it up. You can chat here — everything is recorded to keep you safe.", "{{link}}", "A professional picks a client's enquiry.", ["pro", "link"]),
  T("pro.plan_active", "plans", "{{plan}} plan is active", "{{detail}}", "/pro/plan", "A partner plan or credit pack is paid.", ["plan", "detail"]),
  T("pro.review", "reviews", "New {{rating}}-star review", "{{preview}}", "/pro/reviews", "A client reviews a professional.", ["rating", "preview"]),
  T("pro.payout", "payments", "Payout {{status}}", "{{detail}}", "/pro/earnings", "Staff decide a payout request.", ["status", "detail"]),
  T("pro.payout_request", "payments", "Payout request: {{name}}", "{{amount}} requested.", "/admin/pros?tab=payouts", "A professional asks for a payout (sent to staff).", ["name", "amount"]),
  T("pro.complaint", "general", "Complaint about {{name}}", "{{detail}}", "/admin/pros?tab=complaints", "A complaint is filed about a professional (sent to staff).", ["name", "detail"]),
  T("pro.deliverable", "documents", "{{pro}} shared a document", "{{title}} is ready to download.", "{{link}}", "A professional uploads a deliverable for a client.", ["pro", "title", "link"]),
];
export const templateDef = (key: string) => TEMPLATE_DEFAULTS.find((t) => t.key === key) ?? null;

type Vars = Record<string, string | number | null | undefined>;
export const fill = (s: string, vars: Vars = {}) =>
  s.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, k: string) => String(vars[k] ?? "")).replace(/[ \t]{2,}/g, " ").trim();

type Row = { tpl_key: string; lang: string; topic: string; title: string; body: string; link: string; email_subject: string | null; is_enabled: number };
let cache: { at: number; rows: Map<string, Row> } | null = null;
async function overrides(): Promise<Map<string, Row>> {
  if (cache && Date.now() - cache.at < 20_000) return cache.rows;
  const rows = await query<Row>("SELECT tpl_key, lang, topic, title, body, link, email_subject, is_enabled FROM sky_notification_templates").catch(() => [] as Row[]);
  cache = { at: Date.now(), rows: new Map(rows.map((r) => [`${r.tpl_key}|${r.lang}`, r])) };
  return cache.rows;
}
export const clearTemplateCache = () => {
  cache = null;
};

export type Rendered = { topic: NotifyTopic; title: string; body: string; link: string; subject: string; enabled: boolean };
/** Wording for `key` in `lang` (falls back to English, then to the code default). null = unknown key. */
export async function renderTemplate(key: string, vars: Vars = {}, lang = "en"): Promise<Rendered | null> {
  const def = templateDef(key);
  const rows = await overrides();
  const row = rows.get(`${key}|${lang}`) ?? rows.get(`${key}|en`) ?? null;
  if (!def && !row) return null;
  const src = row ?? { topic: def!.topic, title: def!.title, body: def!.body, link: def!.link, email_subject: null, is_enabled: 1 };
  return {
    topic: src.topic as NotifyTopic,
    title: fill(src.title, vars).slice(0, 160),
    body: fill(src.body, vars).slice(0, 500),
    link: fill(src.link, vars).slice(0, 300),
    subject: fill(src.email_subject ?? src.title, vars).slice(0, 200),
    enabled: !!src.is_enabled,
  };
}
