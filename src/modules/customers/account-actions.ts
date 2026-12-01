"use server";

import { isDemoCustomer } from "@/lib/demo";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { createSession, destroyAllSessions } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/tokens";
import { getTranslator } from "@/modules/storefront/i18n";
import { setOrderStatus } from "@/modules/orders/service";
import { emit } from "@/modules/notifications/events";
import { ensureCart, cartLines, resolveCart, saveLines, CartLineSchema, type CartLine } from "@/modules/cart/service";
import { canCancel } from "./orders";
import { ownOrder, requireCustomer } from "./session";

export type AccountFormState = { ok?: string; error?: string; field?: string; at?: number };

const str = (form: FormData, key: string, max = 255) => String(form.get(key) ?? "").trim().slice(0, max);
const orderPath = (number: string) => `/account/orders/${encodeURIComponent(number)}`;

// ─── Orders ───

/** Approve the latest proof, or ask for changes with a comment. */
export async function respondToProof(form: FormData): Promise<void> {
  const number = str(form, "number", 20);
  const me = await requireCustomer(orderPath(number));
  const order = await ownOrder(me.id, number);
  if (!order) redirect("/account/orders");

  const approve = form.get("action") === "approve";
  const comment = str(form, "comment", 2000);
  if (!approve && !comment) redirect(`${orderPath(number)}?changes=1&msg=changes_required#proof`);

  const proof = await db.orderProof.findFirst({ where: { orderId: order.id }, orderBy: { id: "desc" } });
  if (!proof || proof.status !== "pending" || order.status !== "proof_sent") redirect(orderPath(number));

  await db.orderProof.update({ where: { id: proof.id }, data: { status: approve ? "approved" : "changes_requested", customerComment: comment || null, respondedAt: new Date() } });
  if (approve) await setOrderStatus(order.id, "proof_approved", "Customer approved the proof online", "Customer");
  else await db.orderStatusHistory.create({ data: { orderId: order.id, status: order.status, note: `Changes requested: ${comment}`.slice(0, 500), by: "Customer" } });
  await emit({ type: "proof.reply", orderId: order.id, approved: approve, comment: comment || null });

  revalidatePath("/account", "layout");
  redirect(`${orderPath(number)}?msg=${approve ? "proof_approved" : "changes_sent"}`);
}

export async function cancelOrder(form: FormData): Promise<void> {
  const number = str(form, "number", 20);
  const me = await requireCustomer(orderPath(number));
  const order = await ownOrder(me.id, number);
  if (!order) redirect("/account/orders");
  if (!canCancel(order)) redirect(`${orderPath(number)}?msg=cannot_cancel`);

  await setOrderStatus(order.id, "cancelled", "Cancelled by customer", "Customer");
  revalidatePath("/account", "layout");
  redirect(`${orderPath(number)}?msg=cancelled`);
}

/** Put the order's items back in the cart with the same choices. Items that can't be ordered now are skipped. */
export async function reorder(form: FormData): Promise<void> {
  const number = str(form, "number", 20);
  const me = await requireCustomer(orderPath(number));
  const order = await ownOrder(me.id, number);
  if (!order) redirect("/account/orders");

  const items = await db.orderItem.findMany({
    where: { orderId: order.id },
    orderBy: { id: "asc" },
    include: { product: { include: { variants: true, category: { select: { isActive: true } } } } },
  });

  const add: CartLine[] = [];
  const skipped: string[] = [];
  for (const item of items) {
    const p = item.product;
    const cfg = (item.config ?? {}) as Record<string, unknown>;
    // The variant may have been replaced since (options edited): fall back to the same SKU.
    const variant = p?.variants.find((v) => v.id === Number(cfg.variantId ?? item.variantId)) ?? (item.sku ? p?.variants.find((v) => v.sku === item.sku) : undefined);
    if (!p || !variant || !p.isAvailable || !variant.isAvailable || !p.category.isActive) {
      skipped.push(item.name);
      continue;
    }
    const line = CartLineSchema.safeParse({
      key: randomUUID(),
      productId: p.id,
      variantId: variant.id,
      qty: Math.max(1, Number(cfg.qty ?? item.quantity) || 1),
      answers: cfg.answers ?? {},
      notes: item.notes || undefined,
      design: cfg.design ?? null,
      designFiles: Array.isArray(cfg.designFiles) && cfg.designFiles.length ? cfg.designFiles : undefined,
      comboWith: typeof cfg.comboWith === "number" ? cfg.comboWith : null,
    });
    if (line.success) add.push(line.data);
    else skipped.push(item.name);
  }

  if (add.length) {
    const cart = await ensureCart();
    const lines = await cartLines();
    await saveLines(cart.id, [...lines, ...add].slice(0, 50));
    // Drops anything sold out / unpriced right now and reports it on the cart page.
    const resolved = await resolveCart();
    skipped.push(...resolved.removed);
  }

  revalidatePath("/", "layout");
  const q = new URLSearchParams({ reordered: add.length ? "1" : "0" });
  if (skipped.length) q.set("skipped", [...new Set(skipped)].join(", ").slice(0, 600));
  redirect(`/cart?${q}`);
}

// ─── Addresses ───

const AddressSchema = z.object({
  id: z.coerce.number().int().optional().catch(undefined),
  label: z.string().trim().max(40).catch(""),
  line: z.string().trim().min(3).max(500),
  city: z.string().trim().max(80).catch(""),
  pincode: z.string().regex(/^\d{6}$/),
  isDefault: z.boolean(),
});

export async function saveAddress(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const t = await getTranslator();
  const me = await requireCustomer("/account/addresses");
  const parsed = AddressSchema.safeParse({
    id: str(form, "id", 12) || undefined,
    label: str(form, "label", 40),
    line: str(form, "line", 500),
    city: str(form, "city", 80),
    pincode: str(form, "pincode", 6),
    isDefault: form.get("is_default") === "on",
  });
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "line");
    return { error: t("required_address"), field, at: Date.now() };
  }
  const d = parsed.data;
  const existing = d.id ? await db.address.findFirst({ where: { id: d.id, customerId: me.id } }) : null;
  if (d.id && !existing) return { error: t("error_generic"), at: Date.now() };

  const count = await db.address.count({ where: { customerId: me.id } });
  const isDefault = d.isDefault || count === 0 || (existing?.isDefault ?? false);
  const data = { label: d.label || "Home", line: d.line, city: d.city || null, pincode: d.pincode, isDefault };

  await db.$transaction(async (tx) => {
    const saved = existing
      ? await tx.address.update({ where: { id: existing.id }, data })
      : await tx.address.create({ data: { ...data, customerId: me.id, name: me.name, phone: me.phone } });
    if (saved.isDefault) await tx.address.updateMany({ where: { customerId: me.id, id: { not: saved.id } }, data: { isDefault: false } });
  });

  revalidatePath("/account/addresses");
  return { ok: t("acc_saved"), at: Date.now() };
}

export async function deleteAddress(form: FormData): Promise<void> {
  const me = await requireCustomer("/account/addresses");
  const id = Number(form.get("id"));
  await db.address.deleteMany({ where: { id, customerId: me.id } });
  if (!(await db.address.count({ where: { customerId: me.id, isDefault: true } }))) {
    const first = await db.address.findFirst({ where: { customerId: me.id }, orderBy: { id: "asc" } });
    if (first) await db.address.update({ where: { id: first.id }, data: { isDefault: true } });
  }
  revalidatePath("/account/addresses");
}

export async function setDefaultAddress(form: FormData): Promise<void> {
  const me = await requireCustomer("/account/addresses");
  const id = Number(form.get("id"));
  const addr = await db.address.findFirst({ where: { id, customerId: me.id } });
  if (!addr) return;
  await db.$transaction([
    db.address.updateMany({ where: { customerId: me.id }, data: { isDefault: false } }),
    db.address.update({ where: { id: addr.id }, data: { isDefault: true } }),
  ]);
  revalidatePath("/account/addresses");
}

// ─── Profile ───

export async function saveProfile(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const t = await getTranslator();
  const me = await requireCustomer("/account/profile");
  const fail = (error: string, field: string): AccountFormState => ({ error, field, at: Date.now() });

  const name = str(form, "name", 120);
  const email = str(form, "email", 191).toLowerCase();
  const company = str(form, "company", 191);
  const gstin = str(form, "gstin", 20).toUpperCase();
  const password = String(form.get("password") ?? "");

  if (name.length < 2) return fail(t("required_name"), "name");
  if (!z.email().safeParse(email).success) return fail(t("invalid_email"), "email");
  if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) return fail(t("invalid_gstin"), "gstin");
  if (password) {
    if (password.length < 8) return fail(t("password_short"), "password");
    if (password !== String(form.get("password_confirmation") ?? "")) return fail(t("password_mismatch"), "password");
  }
  if (isDemoCustomer(me.email) && (email !== me.email || password)) return fail(t("demo_account_locked"), password ? "password" : "email");
  if (await db.customer.findFirst({ where: { email, id: { not: me.id } }, select: { id: true } })) return fail(t("email_taken"), "email");

  await db.customer.update({
    where: { id: me.id },
    data: {
      name,
      email,
      company: company || null,
      gstin: gstin || null,
      ...(email !== me.email && { emailVerifiedAt: null }),
      ...(password && { passwordHash: await hashPassword(password) }),
    },
  });
  if (password) {
    // A new password signs out every other device.
    await destroyAllSessions("CUSTOMER", me.id);
    await createSession("CUSTOMER", me.id);
  }

  revalidatePath("/", "layout");
  return { ok: t("acc_saved"), at: Date.now() };
}
