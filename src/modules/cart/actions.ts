"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { DOCUMENT_TYPES, UploadError, isFile, saveUpload } from "@/lib/storage";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { CustomOptionSchema, ProductOptionSchema, jsonArray, type VariantOptions } from "@/modules/catalog/types";
import { ensureCart, cartLines, findCart, saveLines, type CartLine } from "./service";

export type AddToCartState = { ok?: string; error?: string; at?: number };

const MAX_QTY = 100_000;
const MAX_LINES = 50;

/** Add a product (and optionally its one-click combo extras) to the cart, from the product page form. */
export async function addToCart(_prev: AddToCartState, form: FormData): Promise<AddToCartState> {
  const t = await getTranslator();
  const s = await getSettings();
  const productId = Number(form.get("productId"));
  const product = await db.product.findUnique({
    where: { id: productId },
    include: {
      variants: { where: { isAvailable: true } },
      category: { select: { isActive: true } },
      combos: { include: { comboProduct: { include: { variants: { where: { isAvailable: true } } } } } },
    },
  });
  if (!product || !product.isAvailable || !product.category.isActive) return { error: t("unavailable") };

  const isQuote = product.isQuote && s.feature_quotes;
  if (product.isQuote && !s.feature_quotes) return { error: t("unavailable") };

  // Which variant: match every option value.
  const options = jsonArray(product.options, ProductOptionSchema);
  const chosen: VariantOptions = Object.fromEntries(options.map((o, i) => [o.name, String(form.get(`opt_${i}`) ?? "")]));
  const variant = product.variants.find((v) => {
    const vo = (v.options ?? {}) as VariantOptions;
    return options.every((o) => String(vo[o.name] ?? "") === chosen[o.name]);
  });
  if (!variant) return { error: t("variant_unavailable") };
  if (!isQuote && variant.price === null) return { error: t("unavailable") };

  const qty = Math.floor(Number(form.get("qty") || 1));
  if (!Number.isFinite(qty) || qty < 1 || qty > MAX_QTY) return { error: t("quantity") + ": 1 – " + MAX_QTY };
  if (variant.stockQty !== null) {
    if (variant.stockQty <= 0) return { error: t("sold_out") };
    if (qty > variant.stockQty) return { error: t("only_left", { qty: variant.stockQty }) };
  }

  // Custom-option answers.
  const customOptions = jsonArray(product.customOptions, CustomOptionSchema);
  const answers: CartLine["answers"] = {};
  const today = new Date().toISOString().slice(0, 10);
  try {
    for (const [i, o] of customOptions.entries()) {
      if (o.type === "file") {
        const files = form.getAll(`ans_${i}`).filter(isFile).slice(0, o.multiple ? 10 : 1);
        if (o.required && !files.length) return { error: `${o.label}: ${t("choose")}` };
        if (files.length) answers[i] = await Promise.all(files.map((f) => saveUpload(f, "cart", { types: DOCUMENT_TYPES, maxMb: 10 })));
        continue;
      }
      const raw = String(form.get(`ans_${i}`) ?? "").trim();
      if (!raw) {
        if (o.required) return { error: `${o.label}: ${t("choose")}` };
        continue;
      }
      if (o.type === "select" && !o.values[Number(raw)]) return { error: `${o.label}: ${t("choose")}` };
      if (o.type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw < today)) return { error: `${o.label}: ${t("choose")}` };
      answers[i] = raw.slice(0, o.type === "textarea" ? 2000 : 255);
    }

    // Design upload / "design it for me".
    let design: CartLine["design"] = null;
    let designFiles: string[] | undefined;
    if (product.allowsDesign && s.feature_design_upload) {
      const files = form.getAll("designFile").filter(isFile).slice(0, 5);
      if (form.get("design") === "design_me") design = "design_me";
      else if (files.length) {
        design = "upload";
        designFiles = await Promise.all(files.map((f) => saveUpload(f, "designs", { types: DOCUMENT_TYPES, maxMb: 20 })));
      }
    }

    const notes = String(form.get("notes") ?? "").trim().slice(0, 2000) || undefined;
    if (isQuote && !notes) return { error: t("required_details") };

    const cart = await ensureCart();
    const lines = await cartLines();
    if (lines.length >= MAX_LINES) return { error: t("error_generic") };

    lines.push({ key: randomUUID(), productId: product.id, variantId: variant.id, qty, answers, notes, design, designFiles, comboWith: null });

    // "Frequently bought together" extras that need no choices.
    const added = [product.name];
    if (form.get("mode") === "combo" && !isQuote) {
      const withIds = new Set(form.getAll("with").map(Number));
      for (const c of product.combos) {
        const cp = c.comboProduct;
        if (!withIds.has(cp.id) || !cp.isAvailable || cp.isQuote || cp.variants.length !== 1) continue;
        const cv = cp.variants[0];
        if (cv.price === null || (cv.stockQty !== null && cv.stockQty <= 0)) continue;
        if (jsonArray(cp.options, ProductOptionSchema).length || jsonArray(cp.customOptions, CustomOptionSchema).some((o) => o.required)) continue;
        lines.push({ key: randomUUID(), productId: cp.id, variantId: cv.id, qty: 1, answers: {}, comboWith: product.id });
        added.push(cp.name);
      }
    }

    await saveLines(cart.id, lines);
    revalidatePath("/", "layout");
    return { ok: t("added", { name: added.join(" + ") }), at: Date.now() };
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    throw e;
  }
}

/** Remove one line from the cart (cart page). Combo extras added with it lose their discount automatically. */
export async function removeFromCart(form: FormData): Promise<void> {
  const key = String(form.get("key") ?? "");
  const cart = await findCart();
  if (!cart || !key) return;
  const lines = await cartLines();
  await saveLines(cart.id, lines.filter((l) => l.key !== key));
  revalidatePath("/", "layout");
}
