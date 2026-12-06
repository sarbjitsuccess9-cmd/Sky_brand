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
