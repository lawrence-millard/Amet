import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    {
      url: new URL("/", siteUrl).toString(),
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: new URL("/privacy", siteUrl).toString(),
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: new URL("/terms", siteUrl).toString(),
      lastModified,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];
}
