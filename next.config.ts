import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets several dev servers run side by side (NEXT_DIST_DIR=.next-a npm run dev -- -p 3001).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mysql2"],
  // P3 (deploy kit): NEXT_OUTPUT=standalone builds a self-contained server for the Docker image (deploy/Dockerfile). Unset = unchanged.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // IndexNow ownership file: /<SEO_INDEXNOW_KEY>.txt is served by the SEO module (404 unless the key matches).
  async rewrites() {
    return [{ source: "/:key([A-Za-z0-9-]{8,128}).txt", destination: "/api/seo/indexnow-key/:key" }];
  },
  // P2 (front-end weight): gzip on (Cloudflare re-compresses with brotli), no framework banner header.
  compress: true,
  poweredByHeader: false,
  // P2: HTTP caching for static files so browsers and Cloudflare keep them. `/_next/static/*` is already `immutable` (hashed names).
  // Photos / videos / fonts keep their name when swapped (docs/MEDIA.md), so browsers keep them 7 days and the CDN 30 days;
  // after replacing a file, purge it in Cloudflare (or rename it). HTML is never given a browser max-age: ISR pages carry s-maxage + stale-while-revalidate.
  async headers() {
    const files = "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400";
    return [
      ...["/media/:path*", "/fonts/:path*", "/icons/:path*", "/pdf-fonts/:path*", "/pdfjs/:path*", "/demo/:path*"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: files }] })),
      // Listing pages read ?filters so they are rendered per request, but their HTML is the same for everyone (the member header is a
      // client island): let a CDN keep each filtered URL for a minute. Browsers still revalidate (max-age=0).
      ...["/shop", "/shop/category/:slug", "/shop/deals", "/stores", "/business", "/blog"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=60, stale-while-revalidate=600" }],
      })),
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=86400" }] },
      { source: "/robots.txt", headers: [{ key: "Cache-Control", value: "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" }] },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
    // P3 (memory): don't load every route's code into memory at boot; routes load on first visit (lower idle RSS per instance).
    preloadEntriesOnStart: false,
  },
};

// P2: `ANALYZE=true npm run build` writes the bundle report (client/server/edge treemaps) to <distDir>/analyze. @next/bundle-analyzer is a
// devDependency, so it is only loaded when ANALYZE is set — production installs (npm ci --omit=dev) never need it.
const withAnalyzer: (c: NextConfig) => NextConfig =
  process.env.ANALYZE === "true" ? require("@next/bundle-analyzer")({ enabled: true, openAnalyzer: false }) : (c) => c;

export default withAnalyzer(nextConfig);
