import type { ProductOption, QuantityDiscount, VariantOptions } from "./types";

/** Clean a tier list: drop bad rows, dedupe by minQty (first wins), sort ascending. */
export function normalizeDiscounts(rows: QuantityDiscount[]): QuantityDiscount[] {
  const seen = new Set<number>();
  return rows
    .filter((r) => Number.isFinite(r.minQty) && Number.isFinite(r.percent) && r.percent > 0)
    .map((r) => ({ minQty: Math.max(2, Math.floor(r.minQty)), percent: Math.min(90, Math.round(r.percent * 100) / 100) }))
    .filter((r) => (seen.has(r.minQty) ? false : (seen.add(r.minQty), true)))
    .sort((a, b) => a.minQty - b.minQty);
}

/** % off for a quantity: the tier with the highest minQty ≤ qty. */
export function discountPercentFor(tiers: QuantityDiscount[], qty: number): number {
  let percent = 0;
  for (const t of normalizeDiscounts(tiers)) if (qty >= t.minQty) percent = t.percent;
  return percent;
}

/** Every combination of option values, e.g. Size × Colour. No options → one default combination {}. */
export function optionCombinations(options: ProductOption[]): VariantOptions[] {
  return options.reduce<VariantOptions[]>(
    (acc, opt) => acc.flatMap((combo) => opt.values.map((v) => ({ ...combo, [opt.name]: v }))),
    [{}],
  );
}

/** Stable key for a variant's options, used to match variants when options are edited. */
export function variantKey(options: VariantOptions): string {
  return Object.keys(options)
    .sort()
    .map((k) => `${k}=${options[k]}`)
    .join("|");
}

/** "Size: M · Colour: Blue" */
export function describeVariant(options: VariantOptions): string {
  return Object.entries(options)
    .map(([k, v]) => `${k}: ${v}`)
    .join(" · ");
}

export function formatInr(amount: number | string | { toString(): string } | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const n = Number(amount.toString());
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
}

/** A customer's answer to one custom option: select → chosen value index ("0"); file → uploaded URLs; others → text. */
export type OptionAnswer = string | string[];

/** ₹ extra per unit from custom-option answers (select choice price, or the option's price when filled in). */
export function addOnsFor(customOptions: { type: string; price: number; values: { price: number }[] }[], answers: Record<number, OptionAnswer | undefined>): number {
  let extra = 0;
  customOptions.forEach((o, i) => {
    const a = answers[i];
    if (a === undefined || a === "" || (Array.isArray(a) && a.length === 0)) return;
    if (o.type === "select") extra += Number(o.values[Number(a)]?.price ?? 0);
    else extra += Number(o.price || 0);
  });
  return extra;
}

/** Unit price = (variant price + add-ons) less the quantity discount, rounded to paise. */
export function unitPriceFor(base: number, addOns: number, tiers: QuantityDiscount[], qty: number): number {
  const pct = discountPercentFor(tiers, qty);
  return Math.round((base + addOns) * (1 - pct / 100) * 100) / 100;
}
