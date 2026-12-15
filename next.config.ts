import type { NextConfig } from "next";

const publicCacheControl =
  "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";
const publicRoutes = [
  "/",
  "/privacy",
  "/terms",
  "/robots.txt",
  "/sitemap.xml",
  "/og-image.png",
];

const nextConfig: NextConfig = {
  async headers() {
    return publicRoutes.map((source) => ({
      source,
      headers: [{ key: "Cache-Control", value: publicCacheControl }],
    }));
  },
};

export default nextConfig;
