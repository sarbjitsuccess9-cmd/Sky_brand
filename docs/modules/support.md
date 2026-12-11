# Support: live chat, call-backs, teams (`src/features/support`)

Drop-in buttons for any page (they open a portaled side panel):
```tsx
import { LiveChatButton, CallbackButton } from "@/features/support/components/SupportActions";
<LiveChatButton topic="platform:amazon" context="connecting my Amazon store" />
<CallbackButton topic="leadgen" label="Get a call" />
```
`topic` decides the team via `sky_support_teams.topic_prefixes` (`platform:*` → marketplace, `leadgen` → growth, `mlm` → MLM, `warehouse`, `supply`, `plan`/`billing`, `expert`; else general). Edit the rows to re-route.

- Guests can chat: name + phone, remembered by the `sky_chat` cookie; members chat as themselves. One open chat per visitor. The panel polls every 3 s.
- `/support#chat` and `/support#call` (optionally `?topic=`) open the panels (`SupportAnchors`).
- Staff: **Admin → Support & payments** (`/admin/support`): the live console (below), call-backs, bot messages, and a **Payments** sub-page.
- Offline payments create a call-back (`topic payment:<purpose>`) for the billing team.

## Tables (`057_payments_support.sql`, seed `077_support.sql`)
`sky_support_teams` (team_key, name, topic_prefixes, hours…) · `sky_chat_threads` (topic, team, member_role/id or guest_token, status open|assigned|closed, unread counters) · `sky_chat_messages` (sender member|staff|system) · `sky_callback_requests` (topic, team, phone, preferred_time, status new|called|closed).
Rate limits: 12 new chats and 8 call-backs per IP per hour.

## Related
Experts: members list their own consultancy at `/experts/apply` (`consultants.listing_status` pending → staff approve in Admin → Experts); confirmed sessions are paid online (`expert_session`). Engine: `/engine/enquiries` (storefront forms, `sky_store_enquiries`) and `/engine/events` (`sky_events` + `sky_event_attendees` + book a growth meeting via `eb_meetings`). Demo enquiries: `db/seeds/079_demo_enquiries.sql` (SEED_DEMO=1).

## Live chat routing (migration `068_chat_routing.sql`, seed `080_chat_bot.sql`)
**Customer flow:** greeting + quick-reply chips (bot) → customer's first message → "Connecting you…" → assigned to a live staff member, or queued. Chips set the thread's topic/team and re-route a waiting chat. All bot texts are rows in `sky_chat_bot_messages` (edit in Admin → Support → Bot messages; placeholders `{{name}} {{n}} {{eta}} {{hours}}`; keys: greeting, ask_topic, connecting, assigned, assigned_busy, queue, outside_hours, nobody_online). The widget shows the queue position ("You're #2 — about 6 minutes"), the assigned staff member's first name + initial avatar, typing dots and "Seen ✓✓".

**Staff presence (`staff_presence`):** a staff member is **live** when `status = 'online'` AND `last_seen` is within 60 s. `StaffHeartbeat` (mounted in the admin layout) calls `heartbeatAction` every 20 s while any admin tab is open, so closing the laptop makes them non-live automatically. Online / Away / Offline buttons are on `/admin/support`; Away keeps current chats but gets no new ones; `max_chats` (default 3) and `teams` (empty = all) are per person.

**Assignment (`routing-core.ts`, pure rule in `assign.ts`, tested by `scripts/chat-routing-test.mjs`):**
1. live staff in the thread's team with room (open < max) → fewest open chats, ties → idle longest;
2. else any live staff with room;
3. else everyone is full → the live staff with the **lowest** open count, thread marked `overloaded`;
4. nobody live → thread stays `queued` (position by `queue_since`), a `sky_callback_requests` row is created once, and the chat is assigned as soon as someone goes live.
A staff member who presses **Pick** / **Take over** (or replies to a waiting chat) wins it (`claimed = 1`). Staff who go Offline hand their chats over at once; staff who miss heartbeats for 2 minutes are reassigned. Assignment runs inside a transaction that locks the thread and every live presence row, so two chats can never both take the last free slot. Triggers: new chat, staff status change, close, heartbeat and the widget's poll (≥ 5 s apart). Every decision is logged in `sky_chat_events` (created, queued, assigned, overloaded, claimed, transferred, reassigned, closed, reopened, callback, topic).

**Console (`/admin/support`):** My chats / Queue / All open / Closed / Call-backs / Bot messages; team filter; unread badges; per-staff `open/max` and chats today; customer panel (role, id, plan, contact); canned replies (`sky_chat_canned`); typing indicator both ways; transfer to a live colleague or back to a team queue; close with a tag + note. The page refreshes itself every 4 s. Chat hours: settings `chat_open_hour` / `chat_close_hour` (default 9 / 21, India time) decide the "outside hours" message when nobody is online.

**Tables added:** `staff_presence`, `sky_chat_events`, `sky_chat_bot_messages`, `sky_chat_canned`; new columns on `sky_chat_threads` (status `queued`, claimed, overloaded, assigned_at, queue_since, chips_used, typing_*_at, *_read_msg_id, close_note/tag, callback_id) and `sky_chat_messages` (sender `bot`, `chips`).
Run the tests: `node --env-file-if-exists=.env.local scripts/chat-routing-test.mjs` (uses staff ids ≥ 910000, restores real presence, cleans up).

## Contact registry (migration `076_contact_registry.sql`, seeds `092_contact_registry.sql`, demo `093_demo_staff_roles.sql`)
Every way to reach Sky lives in the DB and is routed to staff who handle that topic (documentation → CA, personal meetings → motivators, influencer asks → influencer manager).

**Tables**
- `sky_staff_roles` — `role_key`, label, sort, active (13 seeded: ca, motivator, influencer_mgr, legal, loan_officer, …).
- `staff_role_assignments` — `staff_id` (`users.id`) × `role_key`; `max_open` (default 5), `languages`, `states`, `cities` (comma lists, matched case-insensitively), `online_ok`, `hours_start/end`, `days`, `is_active`.
- `sky_contact_options` — one card per way to contact: `option_key`, label, blurb, `kind` (chat · voice_call · video_call · callback · meeting · request_form · email), `topic`, `roles` (who handles it), `audience` (`any` incl. guests · `member` · comma list of roles), `min_plan` (entrepreneurs only, via `planAtLeast`), hours/days, `sla_minutes`, `icon`, `contact_value` (mailto/tel), `fields` JSON (dynamic form: `[{name,label,type,required,options}]`), sort, active.
- `sky_requests` (+ `sky_request_events`) — the generic pipeline: status `requested → assigned → in_progress → done|cancelled`, `mode` online|in_person|phone, `city`, `preferred_at`, `details` JSON, `assigned_staff`, `queue_since`, `overloaded`, `due_at` (SLA), `resolution`.
- `sky_support_teams.role_key` — chat teams resolve to the same roles.

**Assignment** (`assign.ts` pure → `requests-core.ts`/`routing-core.ts` SQL, same engine as chat)
1. Pool = active staff holding the option's role. In-person meetings need a city match; online/phone need `online_ok`.
2. "Now" work (callback, chat) uses only live staff (online, heartbeat < 60 s) inside their working hours (India time); scheduled work (`request_form`, `meeting`, slot > 2 h away) can go to any active role-holder.
3. Staff with room (`open < max_open`) → fewest open. All full → fewest open, flagged `overloaded`. No pool → `queued` (`queue_since`), drained by `maintain()` when a matching staff appears/frees up. Row locks stop double assignment.
Chats: team staff holding the team's `role_key` get first refusal.

**Code**: `contact.ts` (`listContactOptions(viewer, {topic?, kinds?})`, `myRequests`, `roleForTopic`), `actions.ts` (`submitRequestAction`, `cancelMyRequestAction`, `requestCallbackAction`), `components/ContactHub.tsx` + `ContactHubServer.tsx` (`<ContactHubServer topic? kinds? showRequests? title? />`). Hubs: `/support#talk`, `/engine/help` (coordinator adds the nav entry), `/seller/help` (nav: "Talk to us"). `CallbackButton`/`LiveChatButton` keep their props.
**Add a way to reach Sky**: admin → `/admin/support?view=options` → New option (pick role, audience, min plan, fields JSON). **Add a role/handler**: `?view=roles` → add role, assign staff with cities/hours/capacity.
**Admin tabs** (`/admin/support`): Requests (filter by status/role, reassign auto or to staff, status, notes, SLA-breach badge), Staff roles, Contact options, Reports (per role & staff: open, done, breaches, avg time).
**Two call-back lists**: legacy `sky_callback_requests` (chat fallback and payment collections) and `sky_requests` kind `callback` (from the buttons).
**Test**: `node --env-file-if-exists=.env.local scripts/chat-routing-test.mjs` (role pool, city match, caps, queue/drain, concurrency).

## AI hooks (AU)
Staff console "Suggest reply" and request "Suggest a first response" call `src/features/automation/ai` (draft only; off when AI has no key). Optional auto-reply is behind flag `ai_auto_reply`. Chat/callback/request/enquiry creation emit events (`emitEvent`) for automation rules. See docs/modules/automation.md.
