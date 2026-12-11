# Notifications & inbox (NT)

One notification pipeline for every panel. Modules call `notify()`; the pipeline writes the in-app inbox row, then pushes / e-mails
according to admin kill switches, the member's own settings, quiet hours and digests, and logs every attempt.

| Piece | Where |
|---|---|
| Contract (never throws) | `src/features/notifications/notify.ts` — `notify`, `notifyDetailed`, `notifyTemplate`, `notifyStaff`, `staffTargets` |
| Pipeline | `core.ts` (`deliver`) · `prefs.ts` · `channels.ts` (adapters) · `templates.ts` · `recipients.ts` |
| Named events (call these from actions) | `events.ts`, `seller.ts` (`forwardSellerNotification`) |
| Reads | `queries.ts` — `unreadFor`, `listFor`, `markReadFor`, `unifiedInbox` |
| Broadcasts | `audience.ts` (segments), `broadcast.ts`, `sweep.ts` (`runNotificationSweep`) |
| UI | `components/NotificationBell.tsx` (client), `PanelBell.tsx` (server wrapper), `InboxPage.tsx`, `InboxList.tsx`, `PrefsPanel.tsx` |
| Admin | `/admin/notifications` · `admin/{actions,queries,Tabs,BroadcastComposer}` · CSV `/admin/notifications/export` |
| API | `GET/POST /api/notifications` (session scoped), `POST /api/notifications/sweep` (cron, `x-automation-secret`) |

## Tables (migration 085, seed 100)
`sky_notifications` (extended: `kind`, `dedupe_key`, `repeat_count`, `template_key`, `broadcast_id`, `importance`, `updated_at`) ·
`sky_notification_topics` (17 topics: label, **is_enabled kill switch**, `locked`, per-channel defaults) ·
`sky_notification_settings` (master switch, channel switches, quiet defaults, retention, digest hour) ·
`sky_notification_templates` (`tpl_key` + `lang`, overrides the code defaults in `templates.ts`) ·
`sky_notification_prefs` (member channel x topic overrides) · `sky_notification_user` (quiet hours, digest, language) ·
`sky_notification_broadcasts` · `sky_notification_log` (push/e-mail/WhatsApp/SMS attempts, held-back and skipped).
Migration 085 also copies the old `seller_notifications` rows into `sky_notifications`.

## notify() in short
```ts
import { notify, notifyTemplate } from "@/features/notifications/notify";
await notify({ to: { role: "customer", id }, topic: "orders", title: "...", body: "...", link: "/account/orders/SKY1",
  dedupe: "order:98047", /* collapse repeats */ once: false, importance: "normal", channels: ["push", "email"] });
await notifyTemplate("order.shipped", { role: "customer", id }, { code: "SKY1" });   // wording from templates.ts / DB override
```
Order inside `deliver()`: master + topic kill switch -> member prefs -> dedupe (collapses into one row with `repeat_count`) -> inbox row ->
per channel: global channel switch -> quiet hours (queued, released by the sweep) -> digest (queued) -> adapter send -> `sky_notification_log`.
The inbox row is always written unless the topic is switched off. `account` is a locked topic (cannot be muted).

## Channels
`push` (FCM via `appsupport/push.ts` `pushStored`; console fallback without Firebase) and `email` (EmailJS) are live. `whatsapp` / `sms` are
adapter stubs: call `registerAdapter({ channel, configured, send })` from `channels.ts` when a provider is chosen, then switch it on in
Admin -> Notifications -> Defaults & switches.

## Panels
`<PanelBell tone="light|dark|seller" />` (server; reads the session) or `<NotificationBell inboxHref=... />` (client). Inbox path per role:
`inboxPath(role)` in `types.ts` (customer `/account/notifications`, entrepreneur `/engine/notifications`, seller `/seller/notifications`,
network `/network/notifications`, franchise `/franchise/notifications`, admin `/admin/notifications`). Each page renders
`<InboxPageBody tone=... />`: All, Notifications, Chats (recorded business chat), Support, Settings. A new panel = add a case to `inboxPath`
and mount the bell. On phones the site header hides the bell (no room) and the mobile menu has an "Inbox & notifications" link.

## Where notify() is wired (action sites)
orders/actions (placed, paid, return request) · admin/actions (order status, document status, team message / plan change) ·
engine/orders/actions, seller/orders/actions (status) · payments/server (success, offline), api/payments/webhook (failed) ·
support/server (new chat -> staff, staff reply), support/actions (mark read) · messaging/service (recorded chat message, mark read) ·
storefront/actions (enquiry) · reviews/actions (new, reply) · funding/core `notifyMember` (loan status) · learn/enroll (certificate) ·
influencers/admin-actions (decision) · seller/ads/serve (budget out). Seller legacy `notifySeller` helpers now forward to the shared inbox
(and mirror into `seller_notifications` for older readers).

## Sweep (cron)
`runNotificationSweep()`: plan reminders (3 days / 1 day / ended), webinar reminders (24 h / 1 h), due broadcasts, quiet-hours release,
digest e-mails, purge of old read rows and log. Run it every 5-15 minutes: `POST /api/notifications/sweep` with `x-automation-secret:
$AUTOMATION_SECRET` (open in dev without a secret, forbidden in production without one) or from the automation scheduler. Admin can also
run it from the page header.

## Admin (`requirePermission("messages", ...)`, every change is audited)
My inbox · Broadcasts (segment by user type, plan, state, last active; live audience count; test send; schedule; chunked send of 300 per pass) ·
Message templates (edit wording, add languages, switch a message off, reset) · Delivery log (filters, retry failed, CSV) ·
Defaults & switches (master, per channel, per topic, quiet hours, digest hour, retention).

## Adding things
New topic: insert into `sky_notification_topics` (new seed) and add it to `TOPICS` + `TOPIC_META`. New template: add to `TEMPLATE_DEFAULTS`
in `templates.ts` and call `notifyTemplate`. Emits `notification.broadcast.sent` to the automation engine when a broadcast finishes.
