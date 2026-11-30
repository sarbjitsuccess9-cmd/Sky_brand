import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets several dev servers run side by side (NEXT_DIST_DIR=.next-a npm run dev -- -p 3001).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mysql2"],
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;
