import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { activeCategories } from "@/modules/storefront/catalog";
import { ShopView } from "../shop-view";

async function findCategory(slug: string) {
  return (await activeCategories()).find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps<"/shop/[slug]">): Promise<Metadata> {
  const category = await findCategory((await params).slug);
  return category ? { title: category.label, description: category.blurb ?? undefined, openGraph: { images: category.image ? [category.image] : undefined } } : {};
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/shop/[slug]">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const category = await findCategory(slug);
  if (!category) notFound();
  return <ShopView category={category} params={query} />;
}
