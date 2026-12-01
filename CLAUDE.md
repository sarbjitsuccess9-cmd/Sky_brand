# Sky Brand — agent guide (read this first, then only the module doc you need)

Sky Brand = marketplace (**US**) + Business Engine for entrepreneurs (**YOU**) in one Next.js 16 app on the
existing **mvogms MySQL schema**. Don't read the whole repo — use the map below and open one module doc.

## Map
| Area | Routes | Code | Doc |
|---|---|---|---|
| Site shell (header, US/YOU switch, footer, tab bar) | all `(site)` pages | `src/components/layout/*` | docs/DESIGN.md |
| Home (US) + YOU landing | `/`, `/you`, `/partner` | `src/app/(site)/page.tsx`, `src/features/home/*` | docs/modules/home.md |
| Shop (catalog, product, cart, checkout, account) | `/shop/*`, `/cart`, `/checkout`, `/account/*`, `/track`, `/support` | `src/features/catalog`, `cart`, `orders` | docs/modules/shop.md |
| Business Engine wizard + storefronts | `/start`, `/store/[slug]` | `src/features/onboarding`, `storefront` | docs/modules/onboarding.md |
| Engine (entrepreneur back office) | `/engine/*` | `src/features/engine/*` | docs/modules/engine.md |
| Admin (Sky staff) | `/admin/*` | `src/features/admin/*` | docs/modules/admin.md |
| Auth (email, Google, sessions) | `/login`, `/signup`, `/api/auth/google*` | `src/features/auth`, `src/lib/session.ts` | docs/ARCHITECTURE.md |
| Learn / tutorials | `/learn/*` | `src/features/learn` | docs/modules/home.md |
| Media (images/videos) | `/media/*` | `src/lib/media.ts`, `public/media` | docs/MEDIA.md |
| Database | — | `db/migrations`, `db/seeds`, `src/lib/db.ts` | docs/DATABASE.md |

## Run
```bash
cp .env.example .env.local        # set DB_* and SESSION_SECRET
npm install
npm run db:migrate                # applies db/migrations + db/seeds once each (tracked in sky_migrations); demo seeds only with SEED_DEMO=1
npm run dev                       # http://localhost:3000
npm run typecheck                 # must pass before you finish
```
Fresh local DB from the original dump: `bash scripts/db-reset.sh db/original/mvogms_db.sql` (DEV ONLY — drops the DB).
Demo logins: business `meera@halodecor.in`/`demo1234` · shopper `rhea.khanna@example.in`/`demo1234` · staff `admin@skybrand.in`/`admin1234` at `/admin/login`.

## Rules
1. **Feature folders.** Each feature owns `src/features/<name>/` with `queries.ts` (SQL reads), `actions.ts` (form handlers, `"use server"`), `components/`. Pages in `src/app/...` stay thin: fetch → render.
2. **SQL only through `src/lib/db.ts`** (`query`, `one`, `exec`, `transaction`) with `?` placeholders. Never concatenate user input into SQL.
3. **Never change or drop legacy columns** — the PHP system may still use this DB. Add a new numbered file in `db/migrations/` (next free number) for schema changes; seed data goes in `db/seeds/`. Never edit an applied file.
4. **ID mapping:** entrepreneur = `eb_vendor_list.id` (all `user_*` and `eb_*` tables point here); shopper = `client_list.id`; staff = `users.id`. Products of an entrepreneur use `product_list.eb_vendor_id` (`vendor_id` is legacy).
5. **Auth:** `getSession()` / `requireRole("entrepreneur" | "customer" | "admin")` from `src/lib/session.ts`. Every Engine/Admin query must filter by the session's id.
6. **Design:** use tokens from `src/app/globals.css` (`bg-brand`, `text-ink`, `bg-night`, `border-line`, `.wrap`, `.eyebrow`) and kit in `src/components/ui/*`. Images are plain `<img>`/`<Img>` and `<video>` with paths from `src/lib/media.ts`. Read docs/DESIGN.md before building UI.
7. **Copy:** emotional and plain ("Turn your idea into a business", not "Submit"). Prices with `formatINR`; product prices are VARCHAR in the DB → `toNumber()`.
8. Server-only modules start with `import "server-only"`. Client components only where interaction is needed.
9. Next 16: `params`/`searchParams`/`cookies()` are async — always `await` them.
10. Update the module doc in `docs/modules/` when you add routes, tables or actions.
