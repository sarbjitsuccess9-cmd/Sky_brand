# Automation, AI, webhooks, scheduler (workstream AU)

Admin: `/admin/automation` (module key `automation`, nav "Automation & AI"). Code: `src/features/automation/*`. Migration `082_automation.sql`, seed `097_automation.sql`.

One idea: **something happens (event) → rules decide (When / If / Then) → actions run** (notify, task, assign, e-mail, webhook, tag, field, AI). Outside systems get the same events as signed webhooks. AI is an optional helper that is visibly OFF until a key is set.

> The event log is `sky_auto_events` (NOT `sky_events` — that is the Engine growth-meeting table).

## Emitting events (for every other module)
```ts
import { emitEvent } from "@/features/automation/emit";
void emitEvent("order.paid", { orderId, code, total, userRole: "customer", userId, ownerRole: "entrepreneur", ownerId }, { role: "customer", id });
```
- Never throws, never blocks: the event row is stored, the rules run ~40 ms later in the background (hard cap 1.5 s for the caller). Stuck events are retried by the scheduler.
- Payload convention: `userRole/userId` = the person the event is about, `ownerRole/ownerId` = business owner (if any). Keep payloads small and free of secrets; webhooks and AI additionally redact PII.
- Event catalogue with sample payloads: `src/features/automation/catalog.ts` (also feeds the builder's "Data this event carries" and the test panel).

| Event | Emitted from |
|---|---|
| `order.created` | `orders/actions.ts` (after notifyOrderPlaced) |
| `order.paid` | `orders/actions.ts` (verifyRazorpayAction) |
| `order.status` | `admin/actions.ts` (updateOrderStatus) |
| `payment.paid`, `plan.purchased`, `payment.offline_requested` | `payments/server.ts` |
| `payment.failed` | `app/api/payments/webhook/route.ts` |
| `chat.started`, `chat.message` | `support/server.ts` (createThread, addMemberMessage via `emitChatMessage`) |
| `callback.requested` | `support/actions.ts` (requestCallbackAction), `privacy/actions.ts` (urgent call) |
| `request.created` | `support/actions.ts` (submitRequestAction) |
| `enquiry.created` | `storefront/actions.ts` |
| `document.submitted` | `engine/documents/actions.ts` |
| `user.registered` | `accounts/{customers,entrepreneurs,vendors,retailers,network,franchise}.ts` (after recordMembership) |
| `plan.changed`, `plan.extended`, `support.request`, `notification.*` | existing calls from User 360 / notifications (unchanged) |
| `chat.unanswered`, `request.overdue`, `enquiry.stale`, `document.stale`, `digest.daily` | scheduler jobs |

Not wired: the onboarding wizard's document insert (`onboarding/actions.ts`) and lead events (`lead.created` is in the catalogue, ready for leadgen to call).

## Rules
Table `sky_automation_rules`: `event_pattern` (`order.*`, `a.b,c.d`, `*`), `conditions` JSON `{match:"all"|"any", rules:[{field,op,value}]}` (fields: `type`, `payload.*`, `actor.*`, `time.hour`, `time.weekday`), `actions` JSON `[{type, params}]`, `priority` (lower first), `once_key` (template; same value = runs once), `max_per_hour`, `run_count`, `last_run_at`. Text params accept `{{payload.x}}` and `{{vars.x}}`.

Actions (registry `registry.ts`, schemas in `catalog.ts`): `notify` (to all staff / role / staff id / the person / the owner; optional template key), `create_task`, `assign_to_staff` (round_robin | least_busy | specific, pool from `staff_role_assignments`), `send_email`, `webhook`, `add_tag`, `set_field` (whitelist only), `ai_reply` (draft | auto), `ai_classify`, `delay` (resumed by the `automation.resume` job).

Run modes: **live**, **test** ("send for real to me": notifications go only to the tester; tasks and chat messages are skipped) and **dry** (nothing changes). Every run is logged in `sky_automation_runs` with a per-step report. Master switch: flag `automation_rules` (off = events are recorded, no rule runs).

Seed 097 ships 20 rules; 15 are on and only ever notify staff / create staff tasks. Off by default because they message members or need AI: `welcome_new_member`, `enquiry_stale_owner`, `order_to_webhook`, `ai_draft_chat`, `ai_auto_reply_faq`.

## Outbound webhooks
`sky_webhook_endpoints` (URL, `event_pattern`, AES-GCM encrypted secret shown once on create/rotate) + `sky_webhook_deliveries`. Needs flag `webhooks_out`.
- POST JSON `{id, type, created_at, payload}` (PII-redacted) with headers `X-Sky-Event`, `X-Sky-Delivery`, `X-Sky-Signature: t=<unix>,v1=<hex>` where `v1 = HMAC_SHA256(secret, t + "." + rawBody)`. Receivers should reject timestamps older than 5 minutes.
- Retries at 1 min, 5 min, 30 min, 2 h, 6 h, then `dead`. Job `webhooks.retry` drives them; "Resend" in the log retries by hand.
- In production URLs must be https and may not point at private/loopback addresses (SSRF guard); development allows localhost.

## AI layer (`ai/`)
Providers `none | anthropic | openai | gemini` over plain `fetch`. **Keys only from the environment**: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` (optional gateway overrides `ANTHROPIC_BASE_URL`, `OPENAI_BASE_URL`, `GEMINI_BASE_URL`). No key = the AI tab and the staff buttons say "off"; nothing errors.
Guardrails (all checked before every call): flag `ai_assistant` (master / kill switch), daily budget in rupees + daily call cap + max tokens (tab "AI assistant"), PII redaction (phones, e-mails, card/ID numbers) on prompts and answers, 20 s timeout, every call logged in `sky_ai_calls` (no prompt text, no keys), prompts versioned in `sky_ai_prompts` (built-in fallbacks in `prompts.ts`; activate a new version, old ones stay).

Support hooks (minimal, in `src/features/support`):
- **Suggest reply** button in the live-chat composer (`StaffConsole.tsx`) and "Suggest a first response" on contact requests (`admin/Tabs.tsx`). Always a draft in the composer; a person sends. Drafts stored in `sky_ai_drafts`.
- **Auto-reply** (flag `ai_auto_reply` plus rule `ai_auto_reply_faq` or an `ai_reply` step with mode auto): answers plain FAQ questions only while no staff member has replied, labelled "(Automated answer ...)". It hands over with a system message ("A Sky Brand team member will pick this up...") when confidence is low, the customer asks for a person or sounds upset, or after 3 automatic answers. State in `sky_chat_ai_state`.

## Scheduler
`sky_jobs` + `sky_job_runs`; handlers in `jobs.ts`: `events.retry`, `automation.resume`, `webhooks.retry`, `chat.unanswered`, `requests.overdue`, `enquiries.stale`, `documents.stale`, `digest.daily` (08:30), `automation.cleanup` (03:15; events/runs 90 days, deliveries 60, AI calls 180), `notifications.sweep` (off).
Run it every minute from cron: `* * * * * cd /app && node --env-file-if-exists=.env.local scripts/automation-run.mjs` or `curl -X POST -H "x-automation-secret: $AUTOMATION_SECRET" https://site/api/automation/run` (`?job=digest.daily&force=1` to run one now). Production requires `AUTOMATION_SECRET`; development without it is allowed. The Overview tab warns when the scheduler has not run recently; "Run due jobs now" in the Jobs tab does the same by hand.

## Admin UI (`/admin/automation`)
Tabs: Overview, Rules (list, on/off, duplicate, delete, builder), Events, Run history, Webhooks, AI assistant, Jobs, Tasks & tags. Rule builder: `/admin/automation/rules/[id]` (or `new`) with a test panel (dry run / send for real to me). CSV: `/admin/automation/export?what=events|runs|deliveries|ai` (needs `automation` export permission, audited). Permissions via `requirePermission("automation", view|edit|export)`; writes go through `audit()`; dashboard card "Automation" in `widgets.ts`.

## Tables (migration 082)
`sky_auto_events`, `sky_automation_rules`, `sky_automation_runs`, `sky_automation_scheduled`, `sky_automation_tasks`, `sky_automation_tags`, `sky_automation_rr`, `sky_webhook_endpoints`, `sky_webhook_deliveries`, `sky_ai_settings`, `sky_ai_prompts`, `sky_ai_calls`, `sky_ai_drafts`, `sky_chat_ai_state`, `sky_jobs`, `sky_job_runs`.

## Try it
1. `npm run db:migrate`, open `/admin/automation`, open a rule, use "Test it" (dry run first).
2. Submit a call-back at `/support#call`: the rule "New call-back request" creates a task and notifies the support role.
3. `node --env-file-if-exists=.env.local scripts/automation-run.mjs` runs due jobs.
4. Turn on AI: set a key in the environment, flag `ai_assistant`, pick the provider in the AI tab, press "Test the connection".
