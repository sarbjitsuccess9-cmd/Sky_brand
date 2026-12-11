import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets several dev servers run side by side (NEXT_DIST_DIR=.next-a npm run dev -- -p 3001).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mysql2"],
  // IndexNow ownership file: /<SEO_INDEXNOW_KEY>.txt is served by the SEO module (404 unless the key matches).
  async rewrites() {
    return [{ source: "/:key([A-Za-z0-9-]{8,128}).txt", destination: "/api/seo/indexnow-key/:key" }];
  },
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;
