# Front-end performance and caching (P2)

Goal: make the public site faster and cheaper to serve without changing any design, copy, behaviour or feature.
Before = `HEAD` built as-is (root `force-dynamic`). After = the same code plus the changes below. Both are `next start` builds on the same machine, same DB.

## What changed

1. **Public pages are cached (ISR).** The root `export const dynamic = "force-dynamic"` is gone. The site layout no longer reads cookies, so these pages are now static/ISR and carry `s-maxage` headers a CDN can use:
   `/` (2 min), `/you` (10 min), `/about`, `/what-we-provide`, `/legal`, `/legal/[slug]`, `/faq`, `/faq/[category]`, `/compare`, `/compare/[competitor]`, `/in/[[...slug]]`, `/influencers/guidelines` (1 h), `/blog/vlogs`, `/blog/[slug]`, `/business/[slug]`, `/business/sector/[slug]` (10 min), `/shop/p/[slug]` (1 min).
   `[slug]` routes use `generateStaticParams(){return []}` so each page is built on first hit and then cached.
2. **Admin/engine edits refresh the cache.** `src/lib/publicCache.ts` (`publicChanged`, `revalidateProduct`) is called from banner/category/module/product actions (admin, seller, engine) and from SEO content/settings saves; app-config and feature-flag saves revalidate the root layout.
3. **Personal bits moved to client islands** (nothing private is in cached HTML):
   - Header account menu, bell, mobile menu: `SessionProvider` in `src/components/layout/SessionIsland.tsx`. It reads the `sky_u` hint cookie (non-HttpOnly flag, set at login and cleared at logout), a localStorage copy, and `GET /api/me` (`no-store`). An inline script sets `data-u` on `<html>` before paint, so a signed-in user never sees a "Sign in" flash.
   - Product reviews box and the network member commission note: `MemberSwap` + server actions (`src/features/reviews/liveActions.tsx`).
   - View counters: `ContentView` beacon, `POST /api/content-view` (blog posts, products). Drafts are previewed at `/blog/preview/[slug]` (admin only, dynamic).
   - Maintenance mode: `MaintenanceGate` client component; admins still get the red banner and the site.
   - `/business/[slug]` store cards are listed for the public audience (`audience: "anon"`), because the per-viewer privacy filter would otherwise make the cached page viewer-dependent (side effect: a signed-in shopper no longer sees "members only" stores in those 3 sample cards).
4. **HTTP headers (`next.config.ts`).** `compress`, no `X-Powered-By`; `/media`, `/fonts`, `/icons`, `/pdf-fonts`, `/pdfjs`, `/demo`: `public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400`; listing pages (`/shop`, `/shop/category/*`, `/shop/deals`, `/stores`, `/business`, `/blog`): `public, max-age=0, s-maxage=60, stale-while-revalidate=600`; manifest 1 day; robots.txt 10 min browser / 1 h CDN. Next static chunks are already `immutable`.
5. **Images and video.**
   - `npm run media:optimize` (`scripts/media-optimize.mjs`, sharp) writes a `.webp` next to every JPG that is at least 10% smaller (148 files, about 4.7 MB saved of 14.5 MB), 6 hero 64x64 thumbs, and `src/lib/mediaWebp.json`. The JPGs stay as the fallback and are never modified.
   - `Img`, `HeroSlider`, `PdpGallery` emit `<picture class="contents"><source type="image/webp">`. `picture > source {display:none}` in `globals.css` keeps the wrapper from taking a flex/grid slot.
   - Hero slider thumbs used five full 150-365 KB photos for 32 px buttons; they now use the 64 px thumbs.
   - `LazyVideo` (IntersectionObserver): videos below the fold keep their poster, but start downloading only when within 400 px (`preload="none"` before that). Saves 1.1 MB on `/` and about 2 MB on `/you`.
6. **Fonts.** `display: swap` was already set. The two latin-ext downloads (85 KB Inter, 19 KB Bricolage) that loaded only for the rupee sign are replaced by 1 KB subsets of just U+20B9 (`public/fonts/rupee-*.woff2`, `unicode-range` in `globals.css`). Fonts per page: 310 KB to 211 KB.
7. **JS.** `HelpLauncher` (tutorials) loads only inside Engine/Seller/Admin/Account panels (`HelpLauncherGate`, `next/dynamic`, `ssr:false`); the layout chunk shrank. `@next/bundle-analyzer` is a devDependency, used only with `ANALYZE=true npm run build` (report in `.next/analyze/client.html`).

## Before and after (Chromium, cold cache, desktop 1440 and mobile 390, median of 2 runs after a warm-up)

Format: before > after. LCP/TTFB are on a loopback server so only the relative change matters.

| Page | Transferred KB | JS KB | Images KB | Video KB | Fonts KB | Requests | TTFB ms | LCP ms |
|---|---|---|---|---|---|---|---|---|
| desktop  / | 4355 > 2248 | 295 > 315 | 2497 > 1480 | 1079 > 0 | 310 > 211 | 120 > 124 | 121 > 12 | 880 > 364 |
| desktop  /you | 6907 > 4841 | 283 > 315 | 745 > 726 | 5429 > 3382 | 310 > 211 | 83 > 92 | 56 > 12 | 748 > 608 |
| desktop  /shop | 3476 > 3227 | 303 > 323 | 2701 > 2470 | 0 > 0 | 310 > 211 | 145 > 147 | 85 > 47 | 1188 > 764 |
| desktop  /shop/category/1-health-wellness | 1277 > 1122 | 305 > 325 | 507 > 367 | 0 > 0 | 310 > 211 | 106 > 107 | 100 > 63 | 580 > 332 |
| desktop  /shop/p/1-noir-oud-eau-de-parfum | 934 > 998 | 298 > 337 | 206 > 264 | 0 > 0 | 310 > 211 | 82 > 92 | 83 > 24 | 580 > 300 |
| desktop  /blog | 2026 > 1551 | 297 > 317 | 1300 > 825 | 0 > 0 | 292 > 210 | 105 > 106 | 28 > 38 | 496 > 360 |
| desktop  /blog/how-to-get-your-first-10-customers | 804 > 748 | 299 > 319 | 101 > 41 | 0 > 0 | 292 > 210 | 82 > 87 | 43 > 8 | 424 > 204 |
| desktop  /faq | 717 > 709 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 86 > 83 | 44 > 10 | 608 > 236 |
| desktop  /compare | 706 > 701 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 84 > 83 | 44 > 9 | 408 > 316 |
| desktop  /in | 743 > 696 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 103 > 79 | 56 > 9 | 456 > 204 |
| desktop  /legal/privacy | 709 > 702 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 85 > 81 | 36 > 8 | 376 > 308 |
| desktop  /future | 698 > 732 | 269 > 318 | 0 > 0 | 0 > 0 | 292 > 210 | 84 > 93 | 48 > 41 | 360 > 252 |
| desktop  /future/ai-back-office | 748 > 782 | 271 > 321 | 61 > 61 | 0 > 0 | 292 > 210 | 81 > 90 | 49 > 40 | 320 > 300 |
| desktop  /market | 715 > 720 | 304 > 324 | 0 > 0 | 0 > 0 | 292 > 210 | 76 > 80 | 43 > 38 | 272 > 264 |
| desktop  /stores | 3096 > 2531 | 299 > 319 | 2364 > 1793 | 0 > 0 | 292 > 210 | 122 > 126 | 34 > 33 | 456 > 360 |
| desktop  /business | 1885 > 1666 | 271 > 322 | 1159 > 916 | 0 > 0 | 292 > 210 | 91 > 91 | 71 > 63 | 492 > 408 |
| desktop  /business/ac-and-appliance-repair | 901 > 844 | 272 > 318 | 202 > 133 | 0 > 0 | 310 > 211 | 79 > 87 | 72 > 13 | 380 > 244 |
| desktop  /learn | 3351 > 2738 | 271 > 321 | 2214 > 1582 | 436 > 436 | 310 > 211 | 93 > 104 | 43 > 39 | 512 > 360 |
| m390  / | 3750 > 1748 | 295 > 315 | 1933 > 1022 | 1079 > 0 | 310 > 211 | 76 > 79 | 78 > 14 | 516 > 280 |
| m390  /you | 6880 > 4814 | 283 > 315 | 745 > 726 | 5429 > 3382 | 310 > 211 | 57 > 66 | 47 > 11 | 692 > 324 |
| m390  /shop | 2566 > 2209 | 303 > 323 | 1849 > 1507 | 0 > 0 | 310 > 211 | 88 > 90 | 48 > 37 | 1144 > 900 |
| m390  /shop/category/1-health-wellness | 1351 > 1157 | 305 > 325 | 624 > 445 | 0 > 0 | 310 > 211 | 71 > 73 | 84 > 57 | 396 > 308 |
| m390  /shop/p/1-noir-oud-eau-de-parfum | 788 > 852 | 298 > 337 | 87 > 145 | 0 > 0 | 310 > 211 | 54 > 64 | 59 > 10 | 340 > 264 |
| m390  /blog | 1095 > 933 | 297 > 317 | 401 > 236 | 0 > 0 | 292 > 210 | 68 > 71 | 31 > 28 | 332 > 276 |
| m390  /blog/how-to-get-your-first-10-customers | 777 > 721 | 299 > 319 | 101 > 41 | 0 > 0 | 292 > 210 | 56 > 61 | 27 > 9 | 280 > 180 |
| m390  /faq | 691 > 682 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 60 > 57 | 26 > 9 | 264 > 204 |
| m390  /compare | 675 > 673 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 55 > 56 | 36 > 8 | 348 > 236 |
| m390  /in | 680 > 669 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 57 > 53 | 27 > 7 | 220 > 164 |
| m390  /legal/privacy | 682 > 675 | 297 > 317 | 0 > 0 | 0 > 0 | 292 > 210 | 59 > 55 | 41 > 6 | 288 > 176 |
| m390  /future | 657 > 690 | 269 > 318 | 0 > 0 | 0 > 0 | 292 > 210 | 48 > 57 | 36 > 35 | 272 > 244 |
| m390  /future/ai-back-office | 722 > 755 | 271 > 321 | 61 > 61 | 0 > 0 | 292 > 210 | 55 > 64 | 47 > 33 | 512 > 224 |
| m390  /market | 688 > 692 | 304 > 324 | 0 > 0 | 0 > 0 | 292 > 210 | 50 > 54 | 45 > 31 | 360 > 220 |
| m390  /stores | 1432 > 1264 | 299 > 319 | 745 > 572 | 0 > 0 | 292 > 210 | 69 > 73 | 33 > 29 | 380 > 268 |
| m390  /business | 1802 > 1612 | 271 > 322 | 1104 > 885 | 0 > 0 | 292 > 210 | 65 > 68 | 58 > 64 | 440 > 356 |
| m390  /business/ac-and-appliance-repair | 829 > 785 | 272 > 318 | 155 > 99 | 0 > 0 | 310 > 211 | 55 > 63 | 30 > 9 | 392 > 228 |
| m390  /learn | 2262 > 2037 | 271 > 321 | 1151 > 908 | 436 > 436 | 310 > 211 | 58 > 69 | 52 > 37 | 1576 > 1184 |

Notes on the numbers:
- JS is about +20 KB on first load in these runs, not less. The shared bundles are unchanged; what changed is that links to the pages above are now static, so Next prefetches their page chunks (for example `/you`, `/cart`) while the visitor is idle. Initial layout chunk went from 13.4 KB to 9.5 KB gzip. Navigation to those pages is now instant.
- The product page and the pages whose images were already tiny gain little in bytes; the win there is TTFB (about 80 ms to about 10-25 ms) and LCP.
- Home: 4.4 MB to 2.2 MB (video 1.1 MB deferred, images 2.5 MB to 1.5 MB); `/you`: 6.9 MB to 4.8 MB.

Server capacity, same box, 100 concurrent keep-alive connections for 8 s (`load.mjs`):

| Page | Before req/s (p50) | After req/s (p50) |
|---|---|---|
| `/` | 25 (5.4 s) | 173 (0.55 s) |
| `/shop/p/<id>` | 38 (3.1 s) | 278 (0.36 s) |
| `/faq` | 55 (2.0 s) | 413 (0.25 s) |

With Cloudflare caching the HTML (rules below) the origin sees roughly one request per page per revalidate window.

## Verification
- Visual: full-page screenshots of 18 pages at desktop and 390 px, before vs after, pixel diff. 26 of 36 are pixel-identical or below 0.5%. The rest differ only in live data: countdown timer, rotating hero or ads, view counts, ranking of equal-score products, and lazy banners that now finish loading earlier. One real regression was found by this (a `<picture>` wrapper inside a flex `gap` row on `/business`) and fixed; it now diffs at 0.175% on desktop and 0% on mobile.
- Privacy: signed in as a shopper and as an entrepreneur, the server HTML of `/`, `/you`, `/faq`, a product, a blog post, `/legal/privacy` and `/business/<slug>` is byte-identical to the visitor HTML (no name, email or id in cached pages). In the browser the header shows the right user, the bell, the cart count (2) and no "Sign in"; reviews box text is correct per role (visitor / shopper / entrepreneur).
- Role sweep (visitor 34 pages, shopper 41, entrepreneur 49): 0 page errors, 0 console errors, 0 4xx/5xx, same as the baseline.
- All ISR routes crawled from the sitemap (about 450 URLs) return 200.

## What is still dynamic, and why
`/shop`, `/shop/category/*`, `/shop/deals`, `/stores`, `/business`, `/blog` (they read `searchParams`; they get CDN headers with a 60 s `s-maxage` instead), `/future*` (personalised: picks and staff-approved prices), `/market`, `/learn`, `/experts`, `/webinars`, everything under `/engine`, `/seller`, `/admin`, `/account`, `/network`, and the sitemap/robots/llms routes (they already send their own `s-maxage`).

## Cloudflare / CDN settings
- Cache everything on the HTML routes above using the origin `Cache-Control` (respect origin headers). Bypass cache when the request has a `sky_session` cookie on routes that are still dynamic (`/shop*`, `/stores`, `/business`, `/blog`, `/future*`, `/learn*`, `/market`): they carry `s-maxage=60`, and for signed-in users some of them show personal content (for example `/shop` picks). Safest rule: cache only for requests without `sky_session`.
- `/api/*`, `/engine/*`, `/seller/*`, `/admin/*`, `/account/*`, `/network/*`, `/pro/*`, `/checkout`: never cache (they send no public `Cache-Control`).
- Purge the HTML cache on every deploy (the cached pages embed the build's chunk URLs). `/_next/static/*`, `/media/*`, `/fonts/*` are safe to keep.
- After swapping a file in `public/media`, purge that URL (assets are cached for a month at the edge).

## Operating notes and risks
- `APP_URL` is baked into cached HTML (canonical and OG URLs): it must be the real public URL when `npm run build` runs.
- The build needs the database for the ISR pages to prerender; without one the layout calls `dynamicIfNoDb()` and the routes silently fall back to dynamic instead of failing the build.
- A request for an unknown slug is cached as a 404 for its revalidate window; the number of cached entries grows with distinct bad URLs (bounded by CDN rules; add a Cloudflare rate-limit if scanned).
- View counts are now a beacon: counted once per tab session per item, and bots that do not run JS no longer inflate them (a small, intended change in the numbers).
- Maintenance mode was verified by code and build only, not by toggling the shared dev DB.
- `motion` to `LazyMotion` (about 15 KB gzip) and a proxy rewrite to cache the `searchParams` listing pages were evaluated and skipped as too risky for "nothing visible changes".

## Re-running
```bash
npm run media:optimize        # after adding or replacing images in public/media
ANALYZE=true npm run build    # bundle report at .next/analyze/client.html
```
