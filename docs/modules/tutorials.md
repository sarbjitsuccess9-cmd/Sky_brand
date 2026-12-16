# Tutorials, guided tours & SVG characters (TV)

A round **?** button in every panel opens a help drawer with tutorials for the page you are on, and can run a spotlight tour (dim page, highlight an element, card with the guide character). Everything is data-driven and edited in `/admin/tutorials`.

## Routes
| Route | What |
|---|---|
| `/help/tutorials`, `/help/tutorials/[slug]` | Public hub + read-through of each tutorial (`?lang=hi`), HowTo JSON-LD, sitemap entries, "Start the live tour" link (`<route>?tour=slug`). Admin-only guides are never public. |
| `/admin/tutorials` | Tabs: Guided tours & tips (search, panel/status filter, reorder, publish/switch off, CSV export), Analytics (7/30/90 days), Academy lessons (the old `tutorials` table, unchanged). Header switches: help drawer, first-time offers. |
| `/admin/tutorials/[id]`, `/admin/tutorials/new` | Editor: details, audience per role, character + pose + expression picker with live preview, steps (add/edit/reorder/delete, selector, page, card position, picture upload/URL, muted loop, checklist, button), English + Hindi fields, live preview in both languages, per-tour stats (reach per step, drop-off). |
| `/admin/tutorials/export` | CSV (permission `tutorials:export`). |
| `GET /api/tours?path=&slug=&preview=1` | Context for the drawer: `here` (route-matching, with steps), `more` (rest of the panel, no steps), `one` (full tour by slug), the person's progress. |
| `POST /api/tours/progress` | `{slug, event, step, lang}`: view, offer, start, step, complete, skip, exit, replay, dismiss, helpful, unhelpful. |

## Tables (migration 093, seed 106)
`sky_tours` (slug, kind tour/tip, panel, route, audience csv of roles or `all`, title/summary in English + `i18n` JSON for other languages, pose, minutes, auto_offer, next_slug, learn_href, video, status draft/published, sort), `sky_tour_steps` (title, body, checklist, `i18n`, selector, route, placement, pose, mood, image, video, cta), `sky_tour_progress` (per `(user_role, user_id, tour)`: started/completed/skipped/dismissed, step, max step, runs), `sky_tour_events` (analytics log: role + id only, never personal data). Switches in `sky_feature_flags`: `help_drawer` (everything off when 0), `help_offers`. Seed = 11 tours (Engine start, PDF designer, lead generator, plan renewal, Seller Hub, admin basics, Partner desk, Network, Franchise, Shop account, "How Sky works") and 3 tips, English + Hindi, `INSERT IGNORE`.

## How matching works (`src/features/tutorials/types.ts`)
- Panel = URL prefix (`/engine`, `/seller`, `/network`, `/franchise`, `/pro`, `/admin`, `/account`). No button on admin login/invite pages.
- `route`: `/engine/pdf` = that page only, `/engine/billing/*` = that page and below, empty = whole panel. Most specific wins.
- Audience: `all` or a list of session roles (entrepreneur, vendor, retailer, network, franchise, pro, admin, customer).
- A step's `selector` is a plain CSS selector (comma lists allowed; first **visible** match wins, so desktop + mobile nav can share one step). Not found within ~3 s (hidden on phones, plan-locked, renamed) = a centred card, never an error. Prefer stable hooks: `a[href="…"]`, `[data-testid]`, `nav[aria-label]`. A step `route` opens that page first; later steps inherit it.

## Client behaviour (`components/HelpLauncher.tsx`, `TourRunner.tsx`)
- `HelpLauncher` is mounted once in `src/app/layout.tsx` (no per-shell edits). It fetches `/api/tours` per page, offers a first-time tour (`auto_offer`, once per session, "Not now" is remembered as dismissed), opens the drawer (right side on desktop, bottom sheet on phones), switches language (EN / हिन्दी, saved in `localStorage`), shows tips inline and helpful 👍/👎.
- `TourRunner`: spotlight + card, arrows/Enter next, Esc or ✕ pauses, "Skip tour" ends. Resumable: step saved in `localStorage` (`sky-tour-active`) and in `sky_tour_progress` for signed-in people, so a reload or another device continues. Walking to a page the tour does not belong to pauses it. Finishing shows a celebrate card with the vote and "Next up" (`next_slug`); a note is also dropped in the person's inbox (`notify`, topic `learning`, once).
- `?tour=slug` in any panel URL starts that tour; `&preview=1` lets staff run drafts (preview never counts in analytics).
- Respects reduced motion (no smooth scroll, transitions off, loops hidden).

## Characters (`src/components/ui/characters`)
`<Character pose mood tone size label? decorative? animate? />`: original inline-SVG mascot "Skye" with 8 poses (wave, think, point, celebrate, confused, read, rocket, shield), 6 expressions (happy, cheer, wow, wink, calm, worried), 4 colourways of the family (sky/Skye, sunny/Sunny, mint/Minty, violet/Vee). Colours are brand tokens (CSS variables), so light and dark panels both work; `role="img"` + `<title>` when `label` is given, `aria-hidden` otherwise; animation only under `prefers-reduced-motion: no-preference`. `CharacterSays` = character + speech bubble. `EmptyState` accepts `character="think"`. Used in the drawer, tour cards, hub, admin empty states, `src/app/not-found.tsx` and `src/app/error.tsx`.

## Rules for other modules
- Add a tutorial from a seed (`INSERT IGNORE` into `sky_tours` + steps) or in the admin; never hard-code tour text in a page.
- Give new UI stable hooks (`data-testid`, `aria-label`) so tours can point at it.
- Events: `tutorial.published` and `tutorial.completed` go through `emitEvent`. Every admin write is audited (`tutorial.*`).
- Adding a language: add a code to `LANGS` and its strings to `UI_TEXT` in `types.ts`; the editor and hub pick it up (text lives in the `i18n` JSON, no migration).

## Verified
Engine tour end-to-end (offer, start, next, reload resumes, Hindi, Esc pause, resume from drawer, skip stays skipped, replay, finish card with next tour), admin create/edit/publish/live preview/delete, 390 px layouts, all seeded selectors resolve on desktop (missing on phones fall back to a centred card). Partner desk tour selectors come from `PRO_NAV` and were not run live (no demo partner account).
