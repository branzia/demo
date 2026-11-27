"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { deleteUpload, isFile, saveUpload, UploadError } from "@/lib/storage";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { getSettings } from "@/modules/settings/service";
import { normalizeDiscounts, optionCombinations, variantKey } from "./pricing";
import { uniqueSlug } from "./slug";
import { CustomOptionSchema, ProductOptionSchema, QuantityDiscountSchema } from "./types";

const money = z.number().min(0).max(10_000_000);

const VariantInput = z.object({
  options: z.record(z.string(), z.string()),
  sku: z.string().trim().max(64).nullable(),
  price: money.nullable(),
  mrp: money.nullable(),
  stockQty: z.number().int().min(-1_000_000).max(10_000_000).nullable(),
  weightGrams: z.number().int().min(0).max(1_000_000).nullable(),
  image: z.string().max(500).nullable(),
  isAvailable: z.boolean(),
});

const ProductInput = z.object({
  name: z.string().trim().min(2, "Enter a product name").max(191),
  slug: z.string().trim().max(180),
  categoryId: z.number().int().positive("Choose a category"),
  description: z.string().max(20_000),
  nameAlt: z.string().trim().max(191),
  descriptionAlt: z.string().max(20_000),
  isAvailable: z.boolean(),
  isFeatured: z.boolean(),
  isQuote: z.boolean(),
  requiresShipping: z.boolean(),
  allowsDesign: z.boolean(),
  hsnCode: z.string().trim().max(8),
  gstRate: z.number().min(0).max(100).nullable(),
  options: z.array(ProductOptionSchema).max(3, "Up to 3 options"),
  variants: z.array(VariantInput).min(1).max(500),
  customOptions: z.array(CustomOptionSchema).max(20),
  quantityDiscounts: z.array(QuantityDiscountSchema).max(20),
  combos: z.array(z.object({ productId: z.number().int().positive(), discount: money })).max(20),
  image: z.string().max(500).nullable(),
  gallery: z.array(z.string().max(500)).max(20),
});

export type ProductInput = z.infer<typeof ProductInput>;

export async function saveProduct(id: number | null, _s: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("catalog.edit");

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "The form could not be read. Reload the page and try again." };
  }
  const parsed = ProductInput.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `${issue.path.join(" › ") || "Form"}: ${issue.message}` };
  }
  const d = parsed.data;

  const existing = id ? await db.product.findUnique({ where: { id }, include: { variants: true } }) : null;
  if (id && !existing) return { error: "Product not found." };
  if (!(await db.category.findUnique({ where: { id: d.categoryId } }))) return { error: "Choose a category." };

  // ── Options must have unique names and unique values ──
  const optionNames = d.options.map((o) => o.name.toLowerCase());
  if (new Set(optionNames).size !== optionNames.length) return { error: "Two options have the same name." };
  for (const o of d.options) {
    if (new Set(o.values.map((v) => v.toLowerCase())).size !== o.values.length) return { error: `Option “${o.name}” has the same value twice.` };
  }

  // ── Variants: exactly one per combination of option values ──
  const submitted = new Map(d.variants.map((v) => [variantKey(v.options), v]));
  const combos = optionCombinations(d.options);
  if (combos.length > 500) return { error: "Too many combinations (max 500). Use fewer option values." };
  const variants = combos.map((options, i) => {
    const v = submitted.get(variantKey(options));
    return {
      options,
      sortOrder: i,
      sku: v?.sku || null,
      price: v?.price ?? null,
      mrp: v?.mrp ?? null,
      stockQty: v?.stockQty ?? null,
      weightGrams: v?.weightGrams ?? null,
      image: v?.image ?? null,
      isAvailable: v?.isAvailable ?? true,
    };
  });

  if (!d.isQuote) {
    const missing = variants.find((v) => v.isAvailable && v.price === null);
    if (missing) return { error: "Every available variant needs a price (or tick “Ask for price”)." };
  }
  const badMrp = variants.find((v) => v.mrp !== null && v.price !== null && v.mrp < v.price);
  if (badMrp) return { error: "MRP can't be lower than the selling price." };

  // ── SKUs must be unique across the whole catalogue ──
  const skus = variants.map((v) => v.sku).filter((s): s is string => Boolean(s));
  if (new Set(skus).size !== skus.length) return { error: "Two variants have the same SKU." };
  if (skus.length) {
    const clash = await db.productVariant.findFirst({ where: { sku: { in: skus }, NOT: existing ? { productId: existing.id } : undefined } });
    if (clash) return { error: `SKU “${clash.sku}” is already used by another product.` };
  }

  // ── Custom options: select needs choices; attribute links must exist ──
  for (const c of d.customOptions) {
    if (c.type === "select" && c.values.length < 2) return { error: `“${c.label}” needs at least two choices.` };
  }
  const customOptions = d.customOptions.map((c) => ({
    ...c,
    multiple: c.type === "file" && c.multiple,
    values: c.type === "select" ? c.values : [],
    price: c.type === "select" ? 0 : c.price,
  }));

  // ── Combos: no self, no duplicates, must exist ──
  const comboIds = [...new Set(d.combos.map((c) => c.productId))].filter((pid) => pid !== existing?.id);
  const comboRows = comboIds.length ? await db.product.findMany({ where: { id: { in: comboIds } }, select: { id: true } }) : [];
  const validCombo = new Set(comboRows.map((r) => r.id));
  const combosToSave = comboIds.filter((pid) => validCombo.has(pid)).map((pid, i) => ({
    comboProductId: pid,
    discount: d.combos.find((c) => c.productId === pid)!.discount,
    sortOrder: i,
  }));

  // ── Photos: keep only our own previous URLs, add new uploads ──
  const previous = new Set([existing?.image, ...((existing?.gallery as string[] | null) ?? [])].filter(Boolean) as string[]);
  let image = d.image && previous.has(d.image) ? d.image : null;
  const gallery = d.gallery.filter((g) => previous.has(g));
  try {
    const main = formData.get("mainImage");
    if (isFile(main)) image = await saveUpload(main, "products");
    for (const f of formData.getAll("galleryFiles")) {
      if (isFile(f) && gallery.length < 20) gallery.push(await saveUpload(f, "products"));
    }
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    throw e;
  }
  if (!image && gallery.length) image = gallery.shift()!;
  const allowedImages = new Set([image, ...gallery].filter(Boolean));
  for (const v of variants) if (v.image && !allowedImages.has(v.image)) v.image = null;

  const prices = variants.filter((v) => v.isAvailable && v.price !== null).map((v) => v.price!);
  const { second_language_code: lang } = await getSettings();
  const translations = {
    ...((existing?.translations as object) ?? {}),
    [lang]: { name: d.nameAlt || undefined, description: d.descriptionAlt || undefined },
  };

  const data = {
    name: d.name,
    slug: await uniqueSlug("product", d.slug || d.name, existing?.id),
    categoryId: d.categoryId,
    description: d.description || null,
    translations,
    isAvailable: d.isAvailable,
    isFeatured: d.isFeatured,
    isQuote: d.isQuote,
    requiresShipping: d.requiresShipping,
    allowsDesign: d.allowsDesign,
    hsnCode: d.hsnCode || null,
    gstRate: d.gstRate,
    options: d.options,
    customOptions,
    quantityDiscounts: normalizeDiscounts(d.quantityDiscounts),
    image,
    gallery,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
  };

  const productId = await db.$transaction(async (tx) => {
    const product = existing
      ? await tx.product.update({ where: { id: existing.id }, data })
      : await tx.product.create({ data });

    // Update variants in place when their options still exist (keeps ids stable for carts), create new ones, remove the rest.
    const byKey = new Map((existing?.variants ?? []).map((v) => [variantKey(v.options as Record<string, string>), v]));
    const keep = new Set<number>();
    // Clear SKUs first so swapping SKUs between variants doesn't hit the unique index.
    if (existing) await tx.productVariant.updateMany({ where: { productId: product.id }, data: { sku: null } });
    for (const v of variants) {
      const match = byKey.get(variantKey(v.options));
      if (match) {
        keep.add(match.id);
        await tx.productVariant.update({ where: { id: match.id }, data: v });
      } else {
        const created = await tx.productVariant.create({ data: { ...v, productId: product.id } });
        keep.add(created.id);
      }
    }
    await tx.productVariant.deleteMany({ where: { productId: product.id, id: { notIn: [...keep] } } });

    await tx.productCombo.deleteMany({ where: { productId: product.id } });
    if (combosToSave.length) await tx.productCombo.createMany({ data: combosToSave.map((c) => ({ ...c, productId: product.id })) });
    return product.id;
  });

  // Remove photos that are no longer used.
  for (const url of previous) if (!allowedImages.has(url)) await deleteUpload(url);

  revalidatePath("/", "layout");
  if (!id && formData.get("another") === "1") redirect("/admin/catalog/products/new?created=1");
  redirect(id ? `/admin/catalog/products/${productId}?saved=1` : "/admin/catalog/products");
}

export async function deleteProduct(id: number): Promise<FormState> {
  await requireAdmin("catalog.delete");
  const product = await db.product.findUnique({ where: { id }, include: { variants: { select: { image: true } } } });
  if (!product) return { error: "Product not found." };

  // Past orders keep their own copy of the name and price, so deleting is safe.
  await db.product.delete({ where: { id } });
  for (const url of [product.image, ...((product.gallery as string[] | null) ?? [])]) await deleteUpload(url);

  revalidatePath("/", "layout");
  redirect("/admin/catalog/products");
}

/** Quick on/off from the product list. */
export async function toggleProductAvailable(id: number, isAvailable: boolean): Promise<void> {
  await requireAdmin("catalog.edit");
  await db.product.update({ where: { id }, data: { isAvailable } });
  revalidatePath("/", "layout");
}
