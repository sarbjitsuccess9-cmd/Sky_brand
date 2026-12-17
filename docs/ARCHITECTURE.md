# Architecture

## Stack
- **Next.js 16 (App Router) + React 19 + TypeScript** — one app serves the marketplace, the Business Engine, storefronts and admin.
- **MySQL / MariaDB** with the original `mvogms` schema, accessed with **mysql2** (raw SQL, like PDO in PHP). No ORM.
- **Tailwind CSS 4** (tokens in `src/app/globals.css`), **motion** for animation, **Embla** for sliders, **Lenis** smooth scroll, **dnd-kit** for drag & drop, **lucide-react** icons.
- **Capacitor 8** wraps the deployed site as an Android/iOS app (`capacitor.config.ts`).

## Folder layout
```
src/
  app/                    routes only (thin)
    (site)/               public website with header/footer — home, shop, learn, account, login
    start/                Business Engine wizard (full-screen, own layout)
    store/[slug]/         generated entrepreneur storefronts (own layout per template)
    engine/               entrepreneur back office (own layout, requireRole("entrepreneur"))
    admin/                Sky staff panel (own layout, requireRole("admin"))
    api/                  route handlers (Google OAuth)
    uploads/[...path]/    serves user uploads from UPLOAD_DIR
  features/<name>/        business logic per feature — queries.ts, actions.ts, components/
  components/ui           design-system kit (Button, Form, Bits, Interactive, Toast)
  components/layout       site shell (SiteHeader, HeaderClient, SiteFooter, Logo)
  components/motion       Reveal, Marquee, CountUp, Parallax, SmoothScroll
  lib/                    db, session, password, storage, settings, format, media, env
db/
  original/               the PHP system's dump (source of truth for the legacy schema)
  migrations/             numbered schema changes on top of it
  seeds/                  reference + demo data
scripts/                  db-migrate.mjs, db-reset.sh, generate-media.mjs
public/media              images & videos (slots in src/lib/media.ts)
```

## How a request flows (PHP comparison)
| PHP | Here |
|---|---|
| `product.php?id=12` | `src/app/(site)/shop/p/[slug]/page.tsx` (server component) |
| `$pdo->prepare(...)` | `query()/one()/exec()` in `src/lib/db.ts` |
| `includes/functions.php` | `src/features/<name>/queries.ts` |
| `if ($_POST) {...}` | `src/features/<name>/actions.ts` (`"use server"` functions used as `<form action>`) |
| `$_SESSION['user_id']` | `getSession()` → `{ uid, role, name, email }` (signed cookie) |
| `header.php` / `footer.php` | `src/app/(site)/layout.tsx` |

## Auth
- One cookie `sky_session` (JWT, HS256, 30 days) signed with `SESSION_SECRET`: `{ uid, role, name, email }`.
- Roles map to the PHP tables: `customer` client_list · `entrepreneur` eb_vendor_list · `vendor` vendor_list · `retailer` b_vendor_list · `network` m_vendor_list · `franchise` f_distributor_list · `admin` users. `requireRole(role | role[])`.
- `/login` and `/signup` take `?as=<role>`; Google works for every role (`/api/auth/google?as=<role>`); `/forgot` → `/reset` links. Details, rate limits and password rules: docs/modules/auth.md.
- Passwords: bcrypt written with PHP's `$2y$` prefix; legacy MD5/SHA-1 accepted (upgrade switch `LEGACY_PASSWORD_UPGRADE`).
- New entrepreneurs start on a free trial — `createEntrepreneur()` in `src/features/accounts/entrepreneurs.ts`.

## US / YOU
- **US** (`/`, `/shop`, `/learn` …) = Sky Brand's own marketplace and services.
- **YOU** (`/you`, `/start`, `/engine`) = the visitor's own business: presenter video, Business Engine wizard, back office.
- The header switch (`ScopeToggle` in `HeaderClient.tsx`) plays a full-screen transition and navigates between `/` and `/you`. The active side is derived from the URL.

## Uploads
`saveUpload(file, folder)` in `src/lib/storage.ts` writes to `UPLOAD_DIR` and returns `/uploads/...`. Swap that file for S3/R2 later; callers only store the returned URL.

## Mobile app
The site is mobile-first with a bottom tab bar, safe-area padding, and a PWA manifest. Capacitor loads the deployed URL (`CAP_SERVER_URL`), so the app always matches the site. `capacitor/www/index.html` is the offline screen. Full guide: `docs/MOBILE.md`; code: `docs/modules/app.md`.

## Working with the live PHP database (mvogms_db)
- Set `DB_NAME=mvogms_db` and `LEGACY_PUBLIC_DIR=<PHP project folder>`. Demo seeds (fixed ids) load only with `SEED_DEMO=1`; if they were applied by mistake, `npm run db:remove-demo` removes the demo entrepreneurs.
- Legacy image values (`uploads/products/6.png?v=…`, several joined with ` | `, empty) go through `resolveImage()` in `src/lib/media.ts` → `/legacy/...` (served from `LEGACY_PUBLIC_DIR`) or a placeholder. Display only — never write resolved paths back.
- `subscription_plans.plan_features` may be a JSON array, a JSON object or plain text → `parseFeatures()` in `src/lib/format.ts`.

| Old PHP area | New app |
|---|---|
| `index.php`, `shop.php`, `product.php`, `cart.php`, `orders/*` | `/`, `/shop`, `/shop/p/[slug]`, `/cart`, `/checkout`, `/account` |
| `login.php`, `register.php` (clients) | `/login`, `/signup` (client_list) |
| `business_services/*` (eb_vendor_list, business_modules) | `/start` wizard, `/engine/*` |
| `vendor/*`, `vendor_b2b/*`, `vendor_retail/*`, `franchise/*` | still served by PHP (legacy vendor tables untouched) |
| `admin/*` | `/admin/*` (new staff panel; PHP admin keeps working) |

## Public pages are cached (P2)
Home, `/you`, product pages, blog posts, FAQ, compare, legal, `/in`, business types are static / ISR (`export const revalidate`, `generateStaticParams() { return [] }` for `[slug]` pages), not rendered per visitor. Rules: (1) nothing under `(site)/layout.tsx` or inside a cached page may read `cookies()` / `headers()` / `getSession()` — the signed-in header (account menu, bell, staff bypass of maintenance) is `components/layout/SessionIsland.tsx` (`sky_u` flag cookie → `/api/me`); (2) personal bits inside a cached page use `MemberSwap` + a server action; (3) after editing data a cached page shows, call `publicChanged(...)` / `revalidateProduct(id)` from `src/lib/publicCache.ts`; (4) `APP_URL` must be the real site URL **at build time** (canonical / JSON-LD URLs are baked into the cached HTML). Numbers, cache headers, Cloudflare rules: `docs/perf/FRONTEND.md`.
