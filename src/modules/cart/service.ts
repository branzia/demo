import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import * as z from "zod";
import { db } from "@/lib/db";
import { hashToken, newToken } from "@/lib/auth/tokens";
import { currentCustomer } from "@/lib/auth/session";
import { getSettings } from "@/modules/settings/service";
import { CustomOptionSchema, QuantityDiscountSchema, jsonArray, type CustomOption, type VariantOptions } from "@/modules/catalog/types";
import { addOnsFor, describeVariant, unitPriceFor } from "@/modules/catalog/pricing";

export const CART_COOKIE = "bz_cart";
const CART_DAYS = 30;

/** One stored cart line. Prices are never stored: they are worked out from the catalogue each time. */
export const CartLineSchema = z.object({
  key: z.string(),
  productId: z.number().int(),
  variantId: z.number().int(),
  qty: z.number().int().min(1),
  /** custom-option answers by option index */
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])).default({}),
  notes: z.string().max(2000).optional(),
  /** "upload" (with designFiles) or "design_me" (adds the design fee once per line) */
  design: z.enum(["upload", "design_me"]).nullable().optional(),
  designFiles: z.array(z.string()).optional(),
  /** added as a "frequently bought together" extra for this main product */
  comboWith: z.number().int().nullable().optional(),
});
export type CartLine = z.infer<typeof CartLineSchema>;

function readLines(value: unknown): CartLine[] {
  return Array.isArray(value) ? value.flatMap((v) => (CartLineSchema.safeParse(v).success ? [CartLineSchema.parse(v)] : [])) : [];
}

/** The visitor's cart row, or null. */
export const findCart = cache(async () => {
  const token = (await cookies()).get(CART_COOKIE)?.value;
  if (!token) return null;
  return db.cart.findUnique({ where: { tokenHash: hashToken(token) } });
});

/** The visitor's cart, created (with its cookie) when missing. Server Actions / Route Handlers only. */
export async function ensureCart() {
  const existing = await findCart();
  if (existing) return existing;
  const token = newToken();
  const customer = await currentCustomer();
  const cart = await db.cart.create({ data: { tokenHash: hashToken(token), customerId: customer?.id ?? null, items: [] } });
  (await cookies()).set(CART_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(Date.now() + CART_DAYS * 86_400_000),
  });
  return cart;
}

export async function cartLines(): Promise<CartLine[]> {
  return readLines((await findCart())?.items);
}

export async function saveLines(cartId: number, lines: CartLine[]) {
  await db.cart.update({ where: { id: cartId }, data: { items: lines } });
}

/** Number of lines, for the header badge. */
export async function cartCount(): Promise<number> {
  return (await cartLines()).length;
}

// ─── Resolving a cart against the catalogue ───

export type ResolvedLine = {
  key: string;
  productId: number;
  variantId: number;
  slug: string;
  name: string;
  image: string | null;
  /** "Size: M · Gift wrap: Yes" */
  summary: string;
  notes: string | null;
  qty: number;
  /** null for quote items */
  unitPrice: number | null;
  /** qty × unitPrice, before combo discount; null for quote items */
  lineTotal: number | null;
  comboDiscount: number;
  designFee: number;
  isQuote: boolean;
  stock: number | null;
  weightGrams: number;
  requiresShipping: boolean;
  categoryId: number;
  gstRate: number | null;
  hsnCode: string | null;
  sku: string | null;
  files: string[];
  line: CartLine;
};

export type ResolvedCart = {
  cartId: number | null;
  couponCode: string | null;
  lines: ResolvedLine[];
  /** names of lines dropped because they can no longer be ordered */
  removed: string[];
  /** names of lines whose quantity was cut down to the stock left */
  adjusted: string[];
  subtotal: number;
  comboSavings: number;
  designFees: number;
  hasQuote: boolean;
  needsShipping: boolean;
  weightGrams: number;
};

/** Human answers: "Gift wrap: Yes", "Name to print: Asha", "Upload your photo: 2 files". */
export function answerSummary(options: CustomOption[], answers: CartLine["answers"]): string[] {
  return options.flatMap((o, i) => {
    const a = answers[i];
    if (a === undefined || a === "" || (Array.isArray(a) && !a.length)) return [];
    if (o.type === "select") {
      const v = o.values[Number(a)];
      return v ? [`${o.label}: ${v.label}`] : [];
    }
    if (o.type === "file") return [`${o.label}: ${Array.isArray(a) ? a.length : 1} file${Array.isArray(a) && a.length > 1 ? "s" : ""}`];
    return [`${o.label}: ${Array.isArray(a) ? a.join(", ") : a}`];
  });
}

/**
 * Work out every line's price from the catalogue, dropping lines whose product
 * or variant is gone, unavailable or sold out. Stored lines are cleaned up too.
 */
export async function resolveCart(): Promise<ResolvedCart> {
  const cart = await findCart();
  const lines = readLines(cart?.items);
  const s = await getSettings();

  const products = lines.length
    ? await db.product.findMany({
        where: { id: { in: [...new Set(lines.map((l) => l.productId))] } },
        include: { variants: true, category: { select: { isActive: true } }, combos: true },
      })
    : [];
  const byId = new Map(products.map((p) => [p.id, p]));

  const kept: ResolvedLine[] = [];
  const removed: string[] = [];
  const adjusted: string[] = [];

  for (const line of lines) {
    const p = byId.get(line.productId);
    const v = p?.variants.find((x) => x.id === line.variantId);
    const isQuote = Boolean(p?.isQuote && s.feature_quotes);
    const ok =
      p && v && p.isAvailable && v.isAvailable && p.category.isActive && (isQuote || v.price !== null) && (v.stockQty === null || v.stockQty > 0);
    if (!ok) {
      removed.push(p?.name ?? "an item");
      continue;
    }
    const qty = v.stockQty === null ? line.qty : Math.min(line.qty, v.stockQty);
    if (qty < line.qty) adjusted.push(p.name);
    const customOptions = jsonArray(p.customOptions, CustomOptionSchema);
    const tiers = jsonArray(p.quantityDiscounts, QuantityDiscountSchema);
    const unit = isQuote ? null : unitPriceFor(Number(v.price), addOnsFor(customOptions, line.answers as never), tiers, qty);
    const files = [
      ...customOptions.flatMap((o, i) => (o.type === "file" ? [line.answers[i]].flat().filter((f): f is string => typeof f === "string" && f.length > 0) : [])),
      ...(line.designFiles ?? []),
    ];
    const summary = [
      describeVariant((v.options ?? {}) as VariantOptions),
      ...answerSummary(customOptions, line.answers),
      line.design === "design_me" ? "Design: please design it for me" : line.design === "upload" && line.designFiles?.length ? "Design: uploaded" : "",
    ]
      .filter(Boolean)
      .join(" · ");

    kept.push({
      key: line.key,
      productId: p.id,
      variantId: v.id,
      slug: p.slug,
      name: p.name,
      image: v.image ?? p.image,
      summary,
      notes: line.notes?.trim() || null,
      qty,
      unitPrice: unit,
      lineTotal: unit === null ? null : Math.round(unit * qty * 100) / 100,
      comboDiscount: 0,
      designFee: line.design === "design_me" && !isQuote ? Number(s.design_fee || 0) : 0,
      isQuote,
      stock: v.stockQty,
      weightGrams: (v.weightGrams ?? 0) * qty,
      requiresShipping: p.requiresShipping,
      categoryId: p.categoryId,
      gstRate: p.gstRate === null ? null : Number(p.gstRate),
      hsnCode: p.hsnCode,
      sku: v.sku,
      files,
      line: { ...line, qty },
    });
  }

  // Combo discounts: a line added "with" a main product gets the combo's ₹ off per unit
  // while that main product is in the cart (for up to as many units as the main line).
  for (const l of kept) {
    if (!l.line.comboWith || l.lineTotal === null) continue;
    const main = kept.find((m) => m.productId === l.line.comboWith && !m.line.comboWith);
    const combo = main && byId.get(main.productId)?.combos.find((c) => c.comboProductId === l.productId);
    if (!main || !combo) continue;
    const units = Math.min(l.qty, main.qty);
    l.comboDiscount = Math.min(l.lineTotal, Math.round(Number(combo.discount) * units * 100) / 100);
  }

  if (cart && (removed.length || adjusted.length)) {
    await saveLines(cart.id, kept.map((l) => l.line));
  }

  const priced = kept.filter((l) => l.lineTotal !== null);
  return {
    cartId: cart?.id ?? null,
    couponCode: cart?.couponCode ?? null,
    lines: kept,
    removed,
    adjusted,
    subtotal: Math.round(priced.reduce((sum, l) => sum + l.lineTotal!, 0) * 100) / 100,
    comboSavings: Math.round(kept.reduce((sum, l) => sum + l.comboDiscount, 0) * 100) / 100,
    designFees: kept.reduce((sum, l) => sum + l.designFee, 0),
    hasQuote: kept.some((l) => l.isQuote),
    needsShipping: kept.some((l) => l.requiresShipping),
    weightGrams: kept.reduce((sum, l) => sum + l.weightGrams, 0),
  };
}

/** Empty the cart after an order is placed (the row and cookie are kept for next time). */
export async function clearCart(cartId: number) {
  await db.cart.update({ where: { id: cartId }, data: { items: [], couponCode: null } });
}
