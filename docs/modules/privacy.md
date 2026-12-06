# Contact privacy & recorded business chat (`src/features/privacy`, `src/features/messaging`)

**Owner's rule:** businesses never see each other's phone/email/WhatsApp/social links and never see each other unless the other chose to be listed. The only way to reach another business is the **recorded chat**. Customers reach a business by phone only for something urgent (logged).

## Policy — one source of truth
`privacy/contact.ts`: `contactAccess(viewer, target, purpose, ctx)` → `full | urgent | none`; `canSeeContact`, `maskPhone`, `maskEmail`.
- staff → full · yourself → full · invoice share page (the issuer's own details) → full · MLM `team` purpose → full only for sponsor→downline with `ctx.downlineOk` (`sky_privacy_prefs.allow_downline_contact`) · experts → never (booked via staff).
- any business account (entrepreneur, vendor, retailer, network, franchise) viewing another → **none** (chat only).
- customer → `urgent` (button flow) unless the store's owner turned **public contact** on for its storefront → full. Anonymous → none (or full only on a store that opted in).

## Visibility (who is listed)
`sky_privacy_prefs` (user_role, user_id): `directory_visibility` public | members_only | hidden (default **hidden**), `public_contact` (default off), `allow_downline_contact`, `urgent_calls` (default on). Edited in **/engine/messages** and **/seller/messages** (`PrivacySettings`).
`privacy/prefs.ts` → `currentAudience()` + `storeListedSql(aud, "e.id")`: marketing/anon/business see `public`; signed-in customers also `members_only`; staff all. Applied in `listLiveStores` (/stores, /business/*), `listStorefronts` (home, marketing = public only), `topSellersInCategory`, and the supply **directory** (`listDirectory`: public OR has B2B/MOQ products OR already connected). Migration 075 marks existing published stores members_only and Sky-featured ones public.

## Chat
Tables (075): `biz_threads` (pair + `context_type/context_ref/context_label`: direct, supply:<connection>, seller, product:<id>, order:<code>), `biz_messages` (`body` shown, `original_enc` AES-GCM original, `flagged`, `flag_reason`, `attachments` JSON, `read_at`), `biz_thread_members` (mute, typing), `biz_blocks`, `biz_reports`; also `sky_contact_reveals`, `sky_privacy_prefs`. The supply connection chat was moved here (old rows copied by the migration).
- `messaging/service.ts`: `openBusinessThread({me,target,contextType,contextRef,contextLabel})` (customer→business and business↔business only; 30 new/hour), `postMessage` (redacts, stores original, 40/min), `pollThread`, `listThreads`, `unreadBizCount(me)` (use for nav badges), mute/block/report.
- `privacy/redact.ts` hides phones (digits, spaced, `+91`, number words), emails (also "x at y dot com"), wa.me/t.me/etc. links, social links, @handles → `[contact hidden]` + notice "For your safety and records, share contact details only via Sky."
- UI: `<MessageBusinessButton targetRole targetId context={{type,ref,label}} />` (sheet with `ChatPanel`), `Inbox` pages `/engine/messages`, `/seller/messages`, `/account/messages` (customers). Poll every 4 s (`pollThreadAction`, DB only), typing, "Seen", attachments (`saveUpload`, 3 files, jpg/png/webp/gif/pdf ≤ 10 MB), search, mute/block/report.
- Product page hook: `<MessageBusinessButton targetRole="entrepreneur" targetId={ownerId} context={{ type: "seller", label: "Ask the seller" }} />` (seller roles: `vendor` / `retailer`).
- **Staff:** `/admin/messages-audit` — all conversations (search names/messages/#), flagged messages with the original, reports, blocks (remove), urgent-call log, join/close a thread, CSV export (`/admin/messages-audit/export?q=&flagged=1&t=`).

## Urgent call (customers)
`UrgentCallButton` → `requestUrgentCallAction`: customer signs in, states a reason (≥12 chars), picks "show number" (one-time) or "call me back" (`sky_callback_requests`, team general). Writes `sky_contact_reveals` (who, target, channel, reason, ip, time); 3/day per customer, 10/day per IP; business is told via a Sky line in their chat; business can switch it off (`urgent_calls`).

## Files touched (masking)
Storefront: `storefront/queries.ts` (strips `settings.contact` + `business.email/mobile/instagram` unless `contactOpen`; adds `contactOpen`, `urgentOk`), `components/StoreChat.tsx` (new), `StoreFrame.tsx`, `StoreSections.tsx` (+FAQ text), `Variants.tsx`, `TemplateKits.tsx` (Message us / Urgent buttons). Directories: `catalog/queries.ts` (`listStorefronts`, `topSellersInCategory`), `storefront/queries.ts` (`listLiveStores`), `supply/queries.ts` (directory filter, chat unread/messages from `biz_*`), `supply/actions.ts` + `NetworkTab.tsx` (recorded + redacted chat, notice). Seller: `seller/leads/queries.ts` + `app/seller/leads/page.tsx` (buyer phone/email hidden unless the seller typed it; reply in chat). Admin: `AdminNav.tsx` (+1 item).
Reviewed, no change needed: experts (phones private, staff-routed; only Sky support numbers shown), warehousing (Sky staff contacts), MLM team lists (no member phones rendered; sponsor rule available via `contactAccess(..., "team")`), mlmbiz BrandDashboard (the programme owner sees their own programme's members), franchise/network pages (own data), invoice share (issuer's own).

## Re-audit
`node scripts/privacy-audit.mjs` (add `--all` for owner-only areas) lists every line in non-owner code that mentions phone/mobile/whatsapp/email/instagram/tel:/mailto:. Each must be own data, behind `contactAccess`/`contactOpen`, or Sky's own contacts. Also: `grep -rn "eb_vendor_list" src | grep -E "mobile|email"` and `grep -rn "contact" src/features/*/queries.ts`.
Test data checks done: kabir sees none of meera's numbers on /store, /stores, supply; a message with "98765 43210" is shown redacted and stored flagged; urgent flow logs rows and stops at 3/day.
