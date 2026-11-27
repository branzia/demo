import * as z from "zod";

/** A choice that makes a different item, e.g. Size: [S, M, L]. Max 3 per product. */
export const ProductOptionSchema = z.object({
  name: z.string().trim().min(1, "Option name is required").max(40),
  values: z.array(z.string().trim().min(1).max(60)).min(1, "Add at least one value").max(30),
});
export type ProductOption = z.infer<typeof ProductOptionSchema>;

export const CUSTOM_OPTION_TYPES = ["select", "text", "textarea", "date", "file"] as const;
export type CustomOptionType = (typeof CUSTOM_OPTION_TYPES)[number];

/** A personalisation input that does not make a new item (name to print, photo upload, gift wrap…). */
export const CustomOptionSchema = z.object({
  source: z.enum(["attribute", "custom"]),
  attributeId: z.number().int().nullable(),
  label: z.string().trim().min(1, "Label is required").max(100),
  type: z.enum(CUSTOM_OPTION_TYPES),
  required: z.boolean(),
  multiple: z.boolean(),
  /** ₹ extra per unit when filled in (text / textarea / date / file) */
  price: z.number().min(0).max(1_000_000),
  /** select only: each choice with its ₹ extra per unit */
  values: z.array(z.object({ label: z.string().trim().min(1).max(100), price: z.number().min(0).max(1_000_000) })).max(50),
});
export type CustomOption = z.infer<typeof CustomOptionSchema>;

/** e.g. {minQty: 10, percent: 5} → 10 or more = 5% off */
export const QuantityDiscountSchema = z.object({
  minQty: z.number().int().min(2).max(1_000_000),
  percent: z.number().gt(0).max(90),
});
export type QuantityDiscount = z.infer<typeof QuantityDiscountSchema>;

export type VariantOptions = Record<string, string>;

/** Read a JSON column as an array, tolerating null / bad data. */
export function jsonArray<T>(value: unknown, schema: z.ZodType<T>): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const r = schema.safeParse(v);
    return r.success ? [r.data] : [];
  });
}
