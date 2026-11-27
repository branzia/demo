"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";

const money = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0, "Can't be negative").max(99_999_999).nullable());
const count = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int("Whole numbers only").min(1, "At least 1").max(10_000_000).nullable());
const day = z.union([z.literal(""), z.iso.date()]).transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));
const check = z.preprocess((v) => v === "on", z.boolean());

const CouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, "At least 3 characters")
      .max(40)
      .regex(/^[A-Z0-9_-]+$/, "Letters, numbers, - and _ only"),
    description: z.string().trim().max(191).transform((v) => v || null),
    type: z.enum(["percent", "fixed", "free_delivery"]),
    value: z.preprocess((v) => (v === "" || v == null ? 0 : v), z.coerce.number().min(0, "Can't be negative").max(99_999_999)),
    maxDiscount: money,
    minOrder: money,
    firstOrderOnly: check,
    isActive: check,
    isPublic: check,
    usageLimit: count,
    perCustomer: count,
    startsAt: day,
    expiresAt: day,
  })
  .superRefine((d, ctx) => {
    if (d.type === "percent" && (d.value <= 0 || d.value > 100)) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter a percentage between 1 and 100" });
    if (d.type === "fixed" && d.value <= 0) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter the amount off" });
    if (d.startsAt && d.expiresAt && d.expiresAt < d.startsAt) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Must be on or after the start date" });
  });

export async function saveCoupon(id: number | null, _s: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("coupons.edit");
  const parsed = CouponSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;

  const clash = await db.coupon.findFirst({ where: { code: d.code, ...(id && { id: { not: id } }) }, select: { id: true } });
  if (clash) return { errors: { code: ["Another coupon already uses this code"] } };

  const categoryIds = form
    .getAll("categoryIds")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  const data = {
    ...d,
    value: d.type === "free_delivery" ? 0 : d.value,
    maxDiscount: d.type === "percent" ? d.maxDiscount : null,
    categoryIds,
  };

  if (id) {
    const updated = await db.coupon.updateMany({ where: { id }, data });
    if (!updated.count) return { error: "Coupon not found." };
  } else {
    await db.coupon.create({ data });
  }
  revalidatePath("/admin/coupons");
  revalidatePath("/account/offers");
  redirect("/admin/coupons");
}

export async function toggleCoupon(id: number): Promise<FormState> {
  await requireAdmin("coupons.edit");
  const c = await db.coupon.findUnique({ where: { id }, select: { isActive: true, code: true } });
  if (!c) return { error: "Coupon not found." };
  await db.coupon.update({ where: { id }, data: { isActive: !c.isActive } });
  revalidatePath("/admin/coupons");
  revalidatePath("/account/offers");
  return { ok: `${c.code} turned ${c.isActive ? "off" : "on"}` };
}

export async function deleteCoupon(id: number): Promise<FormState> {
  await requireAdmin("coupons.delete");
  await db.coupon.deleteMany({ where: { id } });
  revalidatePath("/admin/coupons");
  revalidatePath("/account/offers");
  redirect("/admin/coupons");
}
