"use server";

import { headers } from "next/headers";
import * as z from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { emit } from "@/modules/notifications/events";

export type QuoteFormState = { ok?: string; error?: string; values?: Record<string, string> };

const QuoteSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[^\d+]/g, ""))
    .pipe(z.string().regex(/^\+?\d{10,14}$/)),
  email: z.union([z.literal(""), z.email().max(191)]),
  categoryId: z.coerce.number().int().positive().nullable(),
  productId: z.coerce.number().int().positive().nullable(),
  quantity: z.string().trim().max(60),
  neededBy: z.union([z.literal(""), z.iso.date()]),
  details: z.string().trim().max(5000),
});

/** Public quote request form (/quote). */
export async function submitQuote(_prev: QuoteFormState, form: FormData): Promise<QuoteFormState> {
  const t = await getTranslator();
  const values = Object.fromEntries(["name", "phone", "email", "category_id", "quantity", "needed_by", "details"].map((k) => [k, String(form.get(k) ?? "")]));

  // Bots fill the hidden "website" field; pretend it worked.
  if (String(form.get("website") ?? "")) return { ok: t("quote_sent") };

  const s = await getSettings();
  if (!s.feature_quotes) return { error: t("error_generic"), values };

  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
  if (!rateLimit(`quote:${ip}`, 10, 600).ok) return { error: t("too_many"), values };

  const parsed = QuoteSchema.safeParse({
    name: values.name,
    phone: values.phone,
    email: values.email.trim(),
    categoryId: values.category_id || null,
    productId: String(form.get("product_id") ?? "") || null,
    quantity: values.quantity,
    neededBy: values.needed_by,
    details: values.details,
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const msg = field === "name" ? "required_name" : field === "phone" ? "required_phone" : field === "email" ? "invalid_email" : "error_generic";
    return { error: t(msg), values };
  }
  const d = parsed.data;
  if (!d.details && !d.categoryId && !d.productId) return { error: t("required_details"), values };
  if (d.neededBy && d.neededBy < new Date().toISOString().slice(0, 10)) return { error: t("error_generic"), values };

  const [category, product] = await Promise.all([
    d.categoryId ? db.category.findFirst({ where: { id: d.categoryId, isActive: true }, select: { id: true, name: true } }) : null,
    d.productId ? db.product.findUnique({ where: { id: d.productId }, select: { id: true, name: true, categoryId: true } }) : null,
  ]);

  const quote = await db.quoteRequest.create({
    data: {
      name: d.name,
      phone: d.phone,
      email: d.email || null,
      categoryId: category?.id ?? product?.categoryId ?? null,
      productId: product?.id ?? null,
      subject: product?.name ?? category?.name ?? null,
      quantity: d.quantity || null,
      neededBy: d.neededBy ? new Date(d.neededBy) : null,
      details: d.details || null,
      source: "web",
    },
  });
  await emit({ type: "quote.new", quoteId: quote.id });

  return { ok: t("quote_sent") };
}
