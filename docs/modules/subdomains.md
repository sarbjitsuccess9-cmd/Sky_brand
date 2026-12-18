# Store sub-domains (`<store>.skybrand.in`)

Every entrepreneur store can have its own address, with its own robots.txt, sitemap and canonical URL, so search engines treat it as a site of its own.

**Switch on (needs your hosting):**
1. DNS: add a wildcard record `*.skybrand.in` pointing to the same site as `skybrand.in` (Hostinger: Domains → DNS / Subdomains → wildcard; wildcard TLS certificate must be issued by the host).
2. Environment variable `STORE_SUBDOMAINS=1` (and `APP_URL=https://skybrand.in`), then redeploy.

**How it works** (`src/lib/storeHost.ts`, `src/proxy.ts`):
- `halo-decor.skybrand.in/` → `/store/halo-decor`; `/p/<id>` → `/store/halo-decor/p/<id>`; `/robots.txt` and `/sitemap.xml` → `src/app/store-seo/[slug]/…` (store-only sitemap on the store's own host).
- `/_next`, `/api`, `/media`, `/uploads`, fonts, icons are shared with the main site; any other path (cart, login, shop…) 308-redirects to the main domain.
- Reserved names (`www`, `admin`, `api`, `shop`, `blog`…) never become stores. A slug is 3–40 letters/digits/hyphens.
- Canonical + JSON-LD of a store use `storeAddress(slug)`; with the switch off they stay `/store/<slug>` on the main domain. `user_websites.domain` stores `<slug>.<site host>`.
- Without `STORE_SUBDOMAINS=1` nothing changes.

Search engines: each store sub-domain is a separate host — add the main domain property in Search Console with **Domain** verification (DNS) so sub-domains are covered. The store sitemap is advertised from the store's own robots.txt.
