# Module: Webinars & events (`src/features/webinars`)

Upcoming webinars, workshops, summits, meetups and expos: in Indian states and cities, online, and in other countries. Public listing + detail + registration, member proposals, staff admin with check-in, reminders, replays and feedback.

## Routes
| Route | What |
|---|---|
| `/webinars` | Hero + stats, `WebinarExplorer` (search, mode chips, "This week" and "Free only" `LiquidToggle`s, a `Sheet` with country → state → city, topic, language, price and date range, list/calendar toggle). Sections when nothing is filtered: Starting soon, Near you, Online from anywhere, Other countries, All upcoming. Then past events with replays, and the "Host a webinar" CTA |
| `/webinars/[slug]` | Detail: hero with date/time (IST + event zone + the viewer's zone), About, What you'll learn, Agenda, Speakers, Venue + map link (offline/hybrid), timezone converter, add to calendar (.ics + Google), share, FAQ, `RegisterBox` (sticky card on desktop, bottom bar + `Sheet` on phones). After the event: replay player, slides, transcript, feedback form. Schema.org `Event` JSON-LD. `?t=<token>` opens a guest's private ticket |
| `/webinars/[slug]/ics` | Server-generated `.ics` (with `?t=` it carries that person's join link) |
| `/webinars/[slug]/join?t=` | Tracked join link: marks attendance (`attend_via = join_click`) from 30 min before start to 30 min after end, then redirects to `join_url` |
| `/webinars/[slug]/certificate?t=` | Printable certificate of attendance (only if the event has `certificate = 1` and the person attended) |
| `/webinars/host` | Any signed-in member (not staff) proposes a webinar → `status = 'pending'`. Host is detected: expert (own approved `consultants` listing), entrepreneur, else partner |
| `/webinars/my` | My tickets |
| `/admin/webinars` | Tabs Upcoming / Proposals / Past / All, stats, approve / decline / publish / cancel |
| `/admin/webinars/new`, `/admin/webinars/[id]` | Full editor (incl. host, replay, slides, transcript, `is_promoted`, `promo_weight`) + registrations table (check in, move off waiting list, mark paid, cancel) |
| `/admin/webinars/[id]/checkin` | Door screen for phones: search + one-tap check-in + progress bar |
| `/admin/webinars/[id]/export` | CSV of registrations (formula-injection safe) |

## Data (`db/migrations/073_webinars.sql`, seed `db/seeds/090_webinars.sql`)
- `webinars`: slug, title, kind, topic, language, `mode` (online/offline/hybrid), `country_code/country/state/city/venue/address/map_url`, `timezone` (IANA, event's local zone), `starts_at/ends_at` (**UTC**), price per seat, capacity (0 = unlimited), waitlist flag, `join_url` (registrants only), cover, host fields (`host_type` staff/expert/entrepreneur/partner, `host_ref_id`), JSON text columns `speakers/agenda/outcomes/faq`, `certificate`, `replay_url/slides_url/transcript`, `is_featured`, **`is_promoted` + `promo_weight`**, `status` (draft/pending/published/cancelled/rejected), `proposed_by_role/id`, `review_note`.
- `webinar_registrations`: one per (webinar, email). guests (seats = 1 + guests), status registered/waitlist/cancelled, amount, `pay_status` free/pending/paid, private `token`, attendance (`attended`, `attend_via` join_click/checkin), reminder stamps, rating/feedback, `certificate_no`. `user_role/user_id` are NULL for guests.
- Why not `sky_events`? That table (Engine/Seller growth meetings) has no country/state, seats, price, host or replay fields, and another workstream owns it. Webinars are separate; nothing there is touched.
- The seed uses dates relative to the moment it is applied (UTC), 19 upcoming events (13 Indian states and cities, UAE, Singapore, UK, USA, Nepal) and 2 past events with a replay, transcript and 3 ratings. Applied once by `npm run db:migrate`; `INSERT IGNORE` on the slug.

## Registration rules (`actions.ts`)
- Zod-validated (`schema.ts`), rate limited per IP, seat count checked inside a transaction with the webinar row locked. Full + waitlist on → status `waitlist`; cancelling or raising capacity promotes the waiting list first come first served and emails them.
- Free: registered immediately, confirmation email with the private ticket link. Paid: **member login required**; seat is held with `pay_status = 'pending'`, then `PayButton` with the new payment purpose **`webinar`** (`refId = webinar_registrations.id`; `src/features/payments/handlers/webinar.ts` sets the price on the server = price × seats and marks the registration paid). Without Razorpay keys PayButton records an offline payment and the billing team calls; staff then click "Mark paid".
- Logged-in members get name/email/phone prefilled. Staff accounts register as guests.

## Reminders
`node --env-file-if-exists=.env.local scripts/webinar-reminders.mjs [--dry] [--mark-unsent]` sends the 24 h and 1 h emails through `sendEmail` (`src/features/email/emailjs.ts`). Idempotent: each registration is claimed once per kind (`reminder_24h_at`, `reminder_1h_at`); failed sends are released and retried. Skips unpaid holds and people who registered less than 24 h before start (24 h mail). Not scheduled: run it from cron every 15 minutes. `scripts/webinar-hook.mjs` is the loader hook that lets plain Node import the app's TypeScript.

## Other pages
```tsx
import { WebinarStrip } from "@/features/webinars/components/WebinarStrip";
<WebinarStrip limit={4} topic="export" />   // server component, renders nothing when empty
```
Order: `is_promoted DESC, promo_weight DESC, starts_at`. The visibility/ranking workstream only has to set `webinars.is_promoted` / `promo_weight`.

Site links: header nav "Webinars", mobile drawer, footer (Learn column); Admin nav "Webinars".

## Time handling
`time.ts` converts between event-local wall time and UTC with `Intl` only (no library). `LocalTime` renders IST on the server and adds the viewer's zone after mount (no hydration mismatch).
