import type { NextConfig } from "next";

const publicCacheControl =
  "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";
const privateNoStore =
  "private, no-cache, no-store, max-age=0, must-revalidate";
const privateRoutes = [
  "/app/:path*",
  "/api/:path*",
  "/sign-in/:path*",
  "/sign-up/:path*",
];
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
    return [
      ...privateRoutes.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: privateNoStore }],
      })),
      ...publicRoutes.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: publicCacheControl }],
      })),
    ];
  },
};

export default nextConfig;
