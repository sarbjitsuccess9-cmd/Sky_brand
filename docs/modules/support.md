# Support: live chat, call-backs, teams (`src/features/support`)

Drop-in buttons for any page (they open a portaled side panel):
```tsx
import { LiveChatButton, CallbackButton } from "@/features/support/components/SupportActions";
<LiveChatButton topic="platform:amazon" context="connecting my Amazon store" />
<CallbackButton topic="leadgen" label="Get a call" />
```
`topic` decides the team via `sky_support_teams.topic_prefixes` (`platform:*` → marketplace, `leadgen` → growth, `mlm` → MLM, `warehouse`, `supply`, `plan`/`billing`, `expert`; else general). Edit the rows to re-route.

- Guests can chat: name + phone, remembered by the `sky_chat` cookie; members chat as themselves. The panel polls every 3 s.
- `/support#chat` and `/support#call` (optionally `?topic=`) open the panels (`SupportAnchors`).
- Staff: **Admin → Support & payments** (`/admin/support`): queues by team, reply, assign to me, move team, close/reopen; call-backs tab; **Payments** sub-page.
- Offline payments create a call-back (`topic payment:<purpose>`) for the billing team.

## Tables (`057_payments_support.sql`, seed `077_support.sql`)
`sky_support_teams` (team_key, name, topic_prefixes, hours…) · `sky_chat_threads` (topic, team, member_role/id or guest_token, status open|assigned|closed, unread counters) · `sky_chat_messages` (sender member|staff|system) · `sky_callback_requests` (topic, team, phone, preferred_time, status new|called|closed).
Rate limits: 12 new chats and 8 call-backs per IP per hour.

## Related
Experts: members list their own consultancy at `/experts/apply` (`consultants.listing_status` pending → staff approve in Admin → Experts); confirmed sessions are paid online (`expert_session`). Engine: `/engine/enquiries` (storefront forms, `sky_store_enquiries`) and `/engine/events` (`sky_events` + `sky_event_attendees` + book a growth meeting via `eb_meetings`). Demo enquiries: `db/seeds/079_demo_enquiries.sql` (SEED_DEMO=1).
