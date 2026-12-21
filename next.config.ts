import type { NextConfig } from "next";

// ── Security headers (docs/SECURITY.md) ────────────────────────────────────────────────────────────────────────────────────────────────
// Always on: nosniff, clickjacking guard, referrer + permissions policy, COOP. In production: HSTS and upgrade-insecure-requests.
// CSP is split in two on purpose:
//   • ENFORCED   — only directives that cannot break a page: base-uri, object-src, frame-ancestors.
//   • REPORT-ONLY — the full policy (scripts, styles, frames, connections, form targets). Violations are posted to /api/csp-report and logged;
//     tighten and move directives to the enforced header once the reports are quiet. script-src still allows 'unsafe-inline' because a
//     nonce would make every page dynamic and defeat the ISR/CDN caching (docs/perf/FRONTEND.md).
const prod = process.env.NODE_ENV === "production";
const CSP_ENFORCED = ["base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'", ...(prod ? ["upgrade-insecure-requests"] : [])].join("; ");
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${prod ? "" : " 'unsafe-eval'"} https://checkout.razorpay.com https://www.googletagmanager.com https://accounts.google.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com",
  "media-src 'self' blob: https:",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://api.razorpay.com https://checkout.razorpay.com https://accounts.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "form-action 'self' https://securegw.paytm.in https://securegw-stage.paytm.in https://accounts.google.com",
  "report-uri /api/csp-report",
].join("; ");
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: 'camera=(), microphone=(), usb=(), serial=(), bluetooth=(), interest-cohort=(), geolocation=(self), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")' },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Content-Security-Policy", value: CSP_ENFORCED },
  { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
  ...(prod ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];
// Signed-in areas: never stored by a browser, proxy or CDN, never indexed.
const PRIVATE_AREAS = ["/admin/:path*", "/engine/:path*", "/seller/:path*", "/network/:path*", "/franchise/:path*", "/pro/:path*", "/account/:path*", "/checkout/:path*", "/api/me", "/api/v1/me", "/api/notifications/:path*"];

// ── Agent discovery (Round 9) ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// RFC 8288 Link header on the homepage: where an agent finds the site summary, the Markdown version, the sitemap and the MCP server card.
const AGENT_LINKS = [
  '</llms.txt>; rel="describedby"; type="text/plain"',
  '</index.md>; rel="alternate"; type="text/markdown"',
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
  '</.well-known/mcp/server-card.json>; rel="mcp-server-card"; type="application/json"',
  '</api/mcp>; rel="service-desc"; type="application/json"',
].join(", ");
// Public pages can answer `Accept: text/markdown` (src/proxy.ts), so shared caches must key them on Accept.
const NEGOTIABLE = "/((?!_next/|api/|admin|engine|seller|network|franchise|pro/|account|checkout|cart|login|signup|media/|fonts/|icons/|uploads/|pdf-fonts/|pdfjs/|demo/|\\.well-known/)[^.]*)";
// One canonical host: www.<apex> permanently redirects to APP_URL (duplicate hosts split ranking signals).
const appHost = (() => { try { return new URL(process.env.APP_URL || "").hostname; } catch { return ""; } })();
const canonicalOrigin = (() => { try { return new URL(process.env.APP_URL || "").origin; } catch { return ""; } })();

const nextConfig: NextConfig = {
  // Lets several dev servers run side by side (NEXT_DIST_DIR=.next-a npm run dev -- -p 3001).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mysql2"],
  // P3 (deploy kit): NEXT_OUTPUT=standalone builds a self-contained server for the Docker image (deploy/Dockerfile). Unset = unchanged.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // IndexNow ownership file: /<SEO_INDEXNOW_KEY>.txt is served by the SEO module (404 unless the key matches).
  async rewrites() {
    return [
      { source: "/:key([A-Za-z0-9-]{8,128}).txt", destination: "/api/seo/indexnow-key/:key" },
      // Markdown twin of any public page: /index.md, /faq.md, /blog/some-post.md
      { source: "/index.md", destination: "/api/md?path=/" },
      { source: "/:p(.+)\\.md", destination: "/api/md?path=/:p" },
    ];
  },
  async redirects() {
    if (!appHost || appHost === "localhost" || appHost.startsWith("www.") || /^[\d.]+$/.test(appHost)) return [];
    return [{ source: "/:path*", has: [{ type: "host" as const, value: `www.${appHost}` }], destination: `${canonicalOrigin}/:path*`, permanent: true }];
  },
  // P2 (front-end weight): gzip on (Cloudflare re-compresses with brotli), no framework banner header.
  compress: true,
  poweredByHeader: false,
  // Source maps are never published (they would hand out the original source of every page).
  productionBrowserSourceMaps: false,
  // P2: HTTP caching for static files so browsers and Cloudflare keep them. `/_next/static/*` is already `immutable` (hashed names).
  // Photos / videos / fonts keep their name when swapped (docs/MEDIA.md), so browsers keep them 7 days and the CDN 30 days;
  // after replacing a file, purge it in Cloudflare (or rename it). HTML is never given a browser max-age: ISR pages carry s-maxage + stale-while-revalidate.
  async headers() {
    const files = "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400";
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      ...PRIVATE_AREAS.map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      })),
      ...["/media/:path*", "/fonts/:path*", "/icons/:path*", "/pdf-fonts/:path*", "/pdfjs/:path*", "/demo/:path*"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: files }] })),
      // Listing pages read ?filters so they are rendered per request, but their HTML is the same for everyone (the member header is a
      // client island): let a CDN keep each filtered URL for a minute. Browsers still revalidate (max-age=0).
      ...["/shop", "/shop/category/:slug", "/shop/deals", "/stores", "/business", "/blog"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=60, stale-while-revalidate=600" }],
      })),
      { source: NEGOTIABLE, headers: [{ key: "Vary", value: "Accept" }] },
      { source: "/", headers: [{ key: "Link", value: AGENT_LINKS }, { key: "Content-Signal", value: "search=yes, ai-input=yes, ai-train=yes" }, { key: "Vary", value: "Accept" }] },
      { source: "/index.md", headers: [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=86400" }] },
      { source: "/robots.txt", headers: [{ key: "Cache-Control", value: "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" }] },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
    // P3 (memory): don't load every route's code into memory at boot; routes load on first visit (lower idle RSS per instance).
    preloadEntriesOnStart: false,
    // Build only (scripts/build.mjs sets it): fewer static-generation workers, so a shared host's per-user DB connection cap isn't exceeded.
    ...(Number(process.env.NEXT_BUILD_CPUS) > 0 ? { cpus: Number(process.env.NEXT_BUILD_CPUS) } : {}),
  },
};

// P2: `ANALYZE=true npm run build` writes the bundle report (client/server/edge treemaps) to <distDir>/analyze. @next/bundle-analyzer is a
// devDependency, so it is only loaded when ANALYZE is set — production installs (npm ci --omit=dev) never need it.
const withAnalyzer: (c: NextConfig) => NextConfig =
  process.env.ANALYZE === "true" ? require("@next/bundle-analyzer")({ enabled: true, openAnalyzer: false }) : (c) => c;

export default withAnalyzer(nextConfig);
