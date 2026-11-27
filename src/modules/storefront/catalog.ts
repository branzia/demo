import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import type { Prisma } from "@/generated/prisma/client";
import {
  CustomOptionSchema,
  ProductOptionSchema,
  QuantityDiscountSchema,
  jsonArray,
  type CustomOption,
  type ProductOption,
  type QuantityDiscount,
  type VariantOptions,
} from "@/modules/catalog/types";
import { normalizeDiscounts } from "@/modules/catalog/pricing";
import { getLocale } from "./i18n";

type Translations = Record<string, Record<string, string | undefined>> | null;

/** Text in the visitor's language, plus the other language's version to show underneath. */
async function labels(base: { name: string; translations: unknown }, field = "name") {
  const { alt, enabled, code } = await getLocale();
  const translated = ((base.translations as Translations) ?? {})[code]?.[field]?.trim() || null;
  if (!enabled || !translated) return { label: base.name, altLabel: null };
  return alt ? { label: translated, altLabel: base.name } : { label: base.name, altLabel: translated };
}

async function translatedText(base: { translations: unknown }, field: string, fallback: string | null) {
  const { alt, code } = await getLocale();
  if (!alt) return fallback;
  return ((base.translations as Translations) ?? {})[code]?.[field]?.trim() || fallback;
}

const num = (d: Prisma.Decimal | null | undefined) => (d === null || d === undefined ? null : Number(d));

// ─── Categories ───

export type StoreCategory = { id: number; slug: string; label: string; altLabel: string | null; blurb: string | null; image: string | null; count: number };

export const activeCategories = cache(async (): Promise<StoreCategory[]> => {
  const rows = await db.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: { where: { isAvailable: true } } } } },
  });
  return Promise.all(
    rows.map(async (c) => ({
      id: c.id,
      slug: c.slug,
      ...(await labels(c)),
      blurb: await translatedText(c, "blurb", c.blurb),
      image: c.image,
      count: c._count.products,
    })),
  );
});

// ─── Mega menu ───

export type MenuProduct = { slug: string; label: string; image: string | null; fromPrice: number | null; hasRange: boolean };
export type MenuCategory = StoreCategory & { products: MenuProduct[] };

/** Categories for the header's mega menu, each with its top products (featured first). */
export const megaMenu = cache(async (perCategory = 4): Promise<MenuCategory[]> => {
  const [categories, { feature_quotes }] = await Promise.all([activeCategories(), getSettings()]);
  if (categories.length === 0) return [];
  const rows = await db.product.findMany({
    where: { isAvailable: true, categoryId: { in: categories.map((c) => c.id) } },
    select: { slug: true, name: true, translations: true, image: true, minPrice: true, maxPrice: true, isQuote: true, categoryId: true },
    orderBy: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
  });
  const byCategory = new Map<number, MenuProduct[]>();
  for (const p of rows) {
    const list = byCategory.get(p.categoryId) ?? [];
    if (list.length >= perCategory) continue;
    const isQuote = p.isQuote && feature_quotes;
    list.push({
      slug: p.slug,
      label: (await labels(p)).label,
      image: p.image,
      fromPrice: isQuote ? null : num(p.minPrice),
      hasRange: !isQuote && p.minPrice !== null && p.maxPrice !== null && !p.minPrice.equals(p.maxPrice),
    });
    byCategory.set(p.categoryId, list);
  }
  return categories.map((c) => ({ ...c, products: byCategory.get(c.id) ?? [] }));
});

// ─── Product cards ───

export type ProductCard = {
  id: number;
  slug: string;
  label: string;
  altLabel: string | null;
  category: string;
  description: string;
  image: string | null;
  /** lowest price; null = price on request */
  fromPrice: number | null;
  hasRange: boolean;
  isQuote: boolean;
  available: boolean;
  soldOut: boolean;
  featured: boolean;
  /** MRP of the cheapest variant when it is above the price (strike-through) */
  mrp: number | null;
  /** whole-number % off the MRP, 0 when not on sale */
  discount: number;
  /** option values buyable now, by option name: {"Size": ["S", "M"]} (shop filters) */
  facets: Record<string, string[]>;
};

const cardInclude = {
  category: true,
  variants: { where: { isAvailable: true }, select: { stockQty: true, options: true, price: true, mrp: true }, orderBy: { sortOrder: "asc" } },
} satisfies Prisma.ProductInclude;

type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

/** Sold out = every available variant tracks stock and has none left. */
function isSoldOut(variants: { stockQty: number | null }[]) {
  return variants.length > 0 && variants.every((v) => v.stockQty !== null && v.stockQty <= 0);
}

/** Values of each option across the variants that can be bought (sold-out ones are left out). */
function cardFacets(variants: CardRow["variants"]) {
  const facets: Record<string, string[]> = {};
  for (const v of variants) {
    if (v.stockQty !== null && v.stockQty <= 0) continue;
    for (const [name, value] of Object.entries((v.options ?? {}) as VariantOptions)) {
      if (typeof value !== "string" || !value.trim()) continue;
      const list = (facets[name] ??= []);
      if (!list.includes(value)) list.push(value);
    }
  }
  return facets;
}

/** The cheapest priced variant's MRP and % off, when it is on sale. */
function cardSale(variants: CardRow["variants"], isQuote: boolean) {
  if (isQuote) return { mrp: null, discount: 0 };
  const cheapest = variants.filter((v) => v.price !== null).sort((a, b) => Number(a.price) - Number(b.price))[0];
  const price = num(cheapest?.price);
  const mrp = num(cheapest?.mrp);
  if (price === null || mrp === null || mrp <= price) return { mrp: null, discount: 0 };
  return { mrp, discount: Math.round(((mrp - price) / mrp) * 100) };
}

async function toCard(p: CardRow, quotesOn: boolean): Promise<ProductCard> {
  const isQuote = p.isQuote && quotesOn;
  return {
    id: p.id,
    slug: p.slug,
    ...(await labels(p)),
    category: (await labels(p.category)).label,
    description: (await translatedText(p, "description", p.description)) ?? "",
    image: p.image,
    fromPrice: isQuote ? null : num(p.minPrice),
    hasRange: !isQuote && p.minPrice !== null && p.maxPrice !== null && !p.minPrice.equals(p.maxPrice),
    isQuote,
    available: p.isAvailable && p.variants.length > 0,
    soldOut: isSoldOut(p.variants),
    featured: p.isFeatured,
    ...cardSale(p.variants, isQuote),
    facets: cardFacets(p.variants),
  };
}

/** Products shown in the shop: in an active category. Unavailable ones stay listed with a tag. */
export async function shopProducts(categoryId?: number): Promise<ProductCard[]> {
  const { feature_quotes } = await getSettings();
  const rows = await db.product.findMany({
    where: { category: { isActive: true }, ...(categoryId && { categoryId }) },
    include: cardInclude,
    orderBy: [{ isAvailable: "desc" }, { isFeatured: "desc" }, { category: { sortOrder: "asc" } }, { name: "asc" }],
  });
  return Promise.all(rows.map((p) => toCard(p, feature_quotes)));
}

export async function featuredProducts(limit = 8): Promise<ProductCard[]> {
  const { feature_quotes } = await getSettings();
  const rows = await db.product.findMany({
    where: { isAvailable: true, isFeatured: true, category: { isActive: true } },
    include: cardInclude,
    orderBy: { updatedAt: "desc" },
    take: limit,
  });
  return Promise.all(rows.map((p) => toCard(p, feature_quotes)));
}

// ─── Product page ───

export type PublicVariant = {
  id: number;
  options: VariantOptions;
  price: number | null;
  mrp: number | null;
  stock: number | null;
  image: string | null;
};

export type ComboOffer = {
  id: number;
  slug: string;
  label: string;
  image: string | null;
  price: number;
  discount: number;
  /** can be added straight from this page (no choices to make) */
  oneClick: boolean;
};

export type ProductDetail = {
  id: number;
  slug: string;
  label: string;
  altLabel: string | null;
  description: string;
  englishName: string;
  category: { slug: string; label: string };
  image: string | null;
  gallery: string[];
  fromPrice: number | null;
  isQuote: boolean;
  available: boolean;
  soldOut: boolean;
  allowsDesign: boolean;
  options: ProductOption[];
  customOptions: CustomOption[];
  discounts: QuantityDiscount[];
  variants: PublicVariant[];
  combos: ComboOffer[];
  related: ProductCard[];
};

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length > 0) : [];
}

export async function productBySlug(slug: string): Promise<ProductDetail | null> {
  const s = await getSettings();
  const p = await db.product.findUnique({
    where: { slug },
    include: {
      category: true,
      variants: { where: { isAvailable: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      combos: {
        orderBy: { sortOrder: "asc" },
        include: { comboProduct: { include: { variants: { where: { isAvailable: true } } } } },
      },
    },
  });
  if (!p || !p.category.isActive) return null;

  const isQuote = p.isQuote && s.feature_quotes;
  const options = jsonArray(p.options, ProductOptionSchema);
  const customOptions = jsonArray(p.customOptions, CustomOptionSchema);

  const combos: ComboOffer[] = [];
  for (const c of p.combos) {
    const cp = c.comboProduct;
    const price = num(cp.minPrice);
    if (!cp.isAvailable || cp.isQuote || price === null || cp.variants.length === 0 || isSoldOut(cp.variants)) continue;
    const needsChoice =
      jsonArray(cp.options, ProductOptionSchema).length > 0 || jsonArray(cp.customOptions, CustomOptionSchema).some((o) => o.required);
    combos.push({
      id: cp.id,
      slug: cp.slug,
      label: (await labels(cp)).label,
      image: cp.image,
      price,
      discount: Math.min(Number(c.discount), price),
      oneClick: !needsChoice && cp.variants.length === 1,
    });
  }

  const relatedRows = await db.product.findMany({
    where: { categoryId: p.categoryId, id: { not: p.id }, isAvailable: true },
    include: cardInclude,
    orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
    take: 4,
  });

  return {
    id: p.id,
    slug: p.slug,
    ...(await labels(p)),
    description: (await translatedText(p, "description", p.description)) ?? "",
    englishName: p.name,
    category: { slug: p.category.slug, label: (await labels(p.category)).label },
    image: p.image,
    gallery: strings(p.gallery),
    fromPrice: isQuote ? null : num(p.minPrice),
    isQuote,
    available: p.isAvailable && p.variants.length > 0,
    soldOut: isSoldOut(p.variants),
    allowsDesign: p.allowsDesign && s.feature_design_upload,
    options,
    customOptions,
    discounts: isQuote ? [] : normalizeDiscounts(jsonArray(p.quantityDiscounts, QuantityDiscountSchema)),
    variants: p.variants.map((v) => ({
      id: v.id,
      options: (v.options ?? {}) as VariantOptions,
      price: isQuote ? null : num(v.price),
      mrp: isQuote ? null : num(v.mrp),
      stock: v.stockQty,
      image: v.image,
    })),
    combos: isQuote ? [] : combos,
    related: await Promise.all(relatedRows.map((r) => toCard(r, s.feature_quotes))),
  };
}

export async function activeTestimonials() {
  return db.testimonial.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "desc" }], take: 6 });
}

/** Everything the sitemap lists. */
export async function sitemapEntries() {
  const [categories, products] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    db.product.findMany({ where: { isAvailable: true, category: { isActive: true } }, select: { slug: true, updatedAt: true } }),
  ]);
  return { categories, products };
}
