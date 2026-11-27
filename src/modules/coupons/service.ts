import "server-only";
import { db } from "@/lib/db";
import type { Coupon } from "@/generated/prisma/client";
import { formatInr } from "@/modules/catalog/pricing";
import type { Translator } from "@/modules/storefront/i18n";

export type CouponState = "Active" | "Disabled" | "Expired" | "Scheduled" | "Used up";

/** Last 10 digits of a phone number ("+91 98765-43210" → "9876543210"). */
export function normalizePhone(phone: string | null | undefined): string {
  return String(phone ?? "").replace(/\D/g, "").slice(-10);
}

/** Today as YYYY-MM-DD in the shop's time zone (coupon dates are whole days). */
export function todayIn(timeZone = "Asia/Kolkata"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const dmy = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);

/** How many non-cancelled orders used each code. */
export async function couponUses(codes: string[]): Promise<Map<string, number>> {
  if (!codes.length) return new Map();
  const rows = await db.order.groupBy({ by: ["couponCode"], where: { couponCode: { in: codes }, status: { not: "cancelled" } }, _count: true });
  return new Map(rows.map((r) => [r.couponCode!, r._count]));
}

export function couponState(c: Coupon, uses: number, today: string): CouponState {
  if (!c.isActive) return "Disabled";
  const ends = ymd(c.expiresAt);
  const starts = ymd(c.startsAt);
  if (ends && ends < today) return "Expired";
  if (starts && starts > today) return "Scheduled";
  if (c.usageLimit && uses >= c.usageLimit) return "Used up";
  return "Active";
}

/** e.g. "12% off (up to ₹2,000) on Fashion · min. order ₹3,000" */
export function describeCoupon(c: Pick<Coupon, "type" | "value" | "maxDiscount" | "minOrder">, categoryNames: string[] = []): string {
  const value = Number(c.value);
  const off =
    c.type === "percent"
      ? `${value % 1 ? value.toFixed(2).replace(/0+$/, "") : value}% off${c.maxDiscount ? ` (up to ${formatInr(c.maxDiscount)})` : ""}`
      : c.type === "fixed"
        ? `${formatInr(value)} off`
        : "Free delivery";
  return off + (categoryNames.length ? ` on ${categoryNames.join(", ")}` : "") + (c.minOrder ? ` · min. order ${formatInr(c.minOrder)}` : "");
}

/** Public coupons that can be used today, for "View available offers". */
export async function liveOffers(timeZone?: string): Promise<{ code: string; description: string }[]> {
  const coupons = await db.coupon.findMany({ where: { isPublic: true, isActive: true }, orderBy: { createdAt: "desc" } });
  const uses = await couponUses(coupons.map((c) => c.code));
  const today = todayIn(timeZone);
  return coupons.filter((c) => couponState(c, uses.get(c.code) ?? 0, today) === "Active").map((c) => ({ code: c.code, description: c.description || describeCoupon(c) }));
}

/** Public coupons usable today, with their rule line ("12% off on Fashion · min. order ₹3,000"), for the account Offers page. */
export async function liveOfferCoupons(timeZone?: string): Promise<{ coupon: Coupon; rules: string }[]> {
  const coupons = await db.coupon.findMany({ where: { isPublic: true, isActive: true }, orderBy: { id: "asc" } });
  const uses = await couponUses(coupons.map((c) => c.code));
  const today = todayIn(timeZone);
  const live = coupons.filter((c) => couponState(c, uses.get(c.code) ?? 0, today) === "Active");
  const catIds = [...new Set(live.flatMap((c) => (Array.isArray(c.categoryIds) ? (c.categoryIds as unknown[]).map(Number) : [])))];
  const cats = new Map(catIds.length ? (await db.category.findMany({ where: { id: { in: catIds } }, select: { id: true, name: true } })).map((x) => [x.id, x.name]) : []);
  return live.map((c) => ({
    coupon: c,
    rules: describeCoupon(c, (Array.isArray(c.categoryIds) ? (c.categoryIds as unknown[]).map(Number) : []).flatMap((id) => cats.get(id) ?? [])),
  }));
}

export type CouponItem ={ categoryId: number; price: number | null };

export type CouponResult =
  | { ok: true; message: string; discount: number; coupon: Coupon; description: string; freeDelivery: boolean }
  | { ok: false; message: string; discount: 0 };

/** The discount for a coupon on a set of priced items (pure, for tests). */
export function couponDiscount(
  c: Pick<Coupon, "type" | "value" | "maxDiscount">,
  base: number,
  deliveryFee: number,
): { discount: number; freeDelivery: boolean } {
  if (c.type === "free_delivery") return { discount: deliveryFee, freeDelivery: true };
  let discount = c.type === "percent" ? Math.round((base * Number(c.value)) / 100) : Math.min(Number(c.value), base);
  if (c.maxDiscount) discount = Math.min(discount, Number(c.maxDiscount));
  return { discount: Math.max(0, discount), freeDelivery: false };
}

/**
 * Check a coupon code against the cart, the customer (signed in or by phone)
 * and every rule set on the coupon.
 */
export async function validateCoupon(
  t: Translator,
  code: string,
  items: CouponItem[],
  deliveryFee: number,
  who: { customerId?: number | null; phone?: string | null },
  timeZone?: string,
): Promise<CouponResult> {
  const fail = (message: string): CouponResult => ({ ok: false, message, discount: 0 });

  const clean = code.trim().toUpperCase();
  if (!clean) return fail(t("coupon_enter"));
  const c = await db.coupon.findUnique({ where: { code: clean } });
  if (!c) return fail(t("coupon_invalid"));

  const uses = (await couponUses([c.code])).get(c.code) ?? 0;
  const state = couponState(c, uses, todayIn(timeZone));
  if (state === "Disabled") return fail(t("coupon_disabled"));
  if (state === "Expired") return fail(t("coupon_expired", { date: dmy(c.expiresAt!) }));
  if (state === "Scheduled") return fail(t("coupon_scheduled", { date: dmy(c.startsAt!) }));
  if (state === "Used up") return fail(t("coupon_used_up"));

  const phone = normalizePhone(who.phone);
  const mine = [...(who.customerId ? [{ customerId: who.customerId }] : []), ...(phone.length === 10 ? [{ phone }] : [])];
  if (mine.length) {
    const where = { status: { not: "cancelled" as const }, OR: mine };
    if (c.firstOrderOnly && (await db.order.count({ where })) > 0) return fail(t("coupon_first_only"));
    if (c.perCustomer && (await db.order.count({ where: { ...where, couponCode: c.code } })) >= c.perCustomer) return fail(t("coupon_already_used"));
  }

  const cats = Array.isArray(c.categoryIds) ? (c.categoryIds as unknown[]).map(Number).filter(Number.isFinite) : [];
  const eligible = items.filter((i) => i.price !== null && (!cats.length || cats.includes(i.categoryId)));
  const catNames = cats.length ? (await db.category.findMany({ where: { id: { in: cats } }, select: { name: true } })).map((x) => x.name) : [];
  if (!eligible.length) return fail(cats.length ? t("coupon_only_cats", { cats: catNames.join(", ") }) : t("coupon_need_priced"));

  const base = eligible.reduce((s, i) => s + (i.price ?? 0), 0);
  if (c.minOrder && base < Number(c.minOrder)) {
    return fail(t("coupon_min_order", { more: formatInr(Number(c.minOrder) - base), min: formatInr(c.minOrder) }));
  }

  const { discount, freeDelivery } = couponDiscount(c, base, deliveryFee);
  const message = freeDelivery
    ? discount
      ? t("coupon_free_delivery_saved", { amount: formatInr(discount) })
      : t("coupon_free_delivery")
    : t("coupon_saved", { amount: formatInr(discount) });

  return { ok: true, message, discount, coupon: c, description: c.description || describeCoupon(c, catNames), freeDelivery };
}
