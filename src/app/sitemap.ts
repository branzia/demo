import type { MetadataRoute } from "next";
import { sitemapEntries } from "@/modules/storefront/catalog";
import { POLICY_KINDS } from "@/modules/storefront/content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL?.replace(/\/+$/, "") || "http://localhost:3000";
  const { categories, products } = await sitemapEntries();
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    ...categories.map((c) => ({ url: `${base}/shop/${c.slug}`, lastModified: c.updatedAt, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({ url: `${base}/p/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...["quote", "about", "contact"].map((p) => ({ url: `${base}/${p}`, changeFrequency: "monthly" as const, priority: 0.5 })),
    ...POLICY_KINDS.map((k) => ({ url: `${base}/policy/${k}`, changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
