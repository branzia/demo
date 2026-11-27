import "server-only";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/auth/session";
import type { DeliveryMethod, PaymentMethod } from "@/generated/prisma/enums";
import { getSettings, deliveryOptions } from "@/modules/settings/service";
import { cartWeight, checkoutCourierRate, liveRatesEnabled } from "@/modules/shipping/service";
import type { Settings } from "@/modules/settings/defaults";
import { resolveCart, type ResolvedCart } from "@/modules/cart/service";
import { validateCoupon, type CouponResult } from "@/modules/coupons/service";
import { razorpayEnabled } from "@/modules/payments/razorpay";
import { formatInr } from "@/modules/catalog/pricing";
import { getTranslator } from "@/modules/storefront/i18n";
import { checkCod, type CodCheck } from "./cod";

export const PAYMENT_ORDER: PaymentMethod[] = ["razorpay", "cod", "upi", "bank", "shop"];

/** Payment methods switched on, in the order they are shown. */
export function paymentOptions(s: Settings): PaymentMethod[] {
  return PAYMENT_ORDER.filter((m) =>
    m === "razorpay" ? razorpayEnabled(s) : m === "cod" ? s.cod_enabled : m === "upi" ? s.pay_upi : m === "bank" ? s.pay_bank : s.pay_shop,
  );
}

export type CheckoutInput = {
  delivery?: string;
  pay?: string;
  pincode?: string;
  addressId?: string;
  coupon?: string;
  phone?: string;
};

/** Live totals for the checkout form. Plain data, sent to the browser. */
export type CheckoutCalc = {
  delivery: DeliveryMethod;
  /** priced items after combo savings */
  subtotal: number;
  designFee: number;
  deliveryFee: number;
  deliveryError: string | null;
  discount: number;
  couponOk: boolean;
  couponCode: string | null;
  couponDesc: string | null;
  couponMessage: string;
  cod: CodCheck;
  totalBeforeCod: number;
  total: number;
  hasQuote: boolean;
  needsShipping: boolean;
  fmt: { subtotal: string; designFee: string; delivery: string; discount: string; codFee: string; total: string };
};

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Work out delivery, coupon, COD and totals for the visitor's cart.
 * The coupon, when valid, is remembered on the cart.
 */
export async function calculateCheckout(input: CheckoutInput, resolved?: ResolvedCart): Promise<{ calc: CheckoutCalc; cart: ResolvedCart; coupon: CouponResult | null }> {
  const [s, t, customer, deliveries] = await Promise.all([getSettings(), getTranslator(), currentCustomer(), deliveryOptions()]);
  const cart = resolved ?? (await resolveCart());

  const option = deliveries.find((d) => d.id === input.delivery) ?? deliveries[0];
  const method: DeliveryMethod = option?.id ?? "pickup";
  let fee = option?.fee ?? 0;

  let pincode = /^\d{6}$/.test(input.pincode ?? "") ? input.pincode! : null;
  if (customer && input.addressId) {
    const saved = await db.address.findFirst({ where: { id: Number(input.addressId) || 0, customerId: customer.id }, select: { pincode: true } });
    pincode = saved?.pincode ?? null;
  }

  const subtotal = round(cart.subtotal - cart.comboSavings);
  // Live courier rate for the pincode and parcel weight, when the shop has switched it on.
  let deliveryError: string | null = null;
  if (option?.live && method === "courier" && cart.needsShipping && pincode && (await liveRatesEnabled())) {
    try {
      const rate = await checkoutCourierRate(pincode, cartWeight(cart.lines), input.pay === "cod");
      if (rate === null) deliveryError = t("courier_unserviceable", { pin: pincode });
      else fee = rate;
    } catch {
      // Courier rates unreachable: the flat courier fee applies.
    }
  }

  const freeAbove = Number(s.free_delivery_above || 0);
  // Orders with nothing to deliver pay no delivery.
  if ((freeAbove && subtotal >= freeAbove) || !cart.needsShipping) fee = 0;

  const code = (input.coupon ?? "").trim();
  const coupon = code
    ? await validateCoupon(
        t,
        code,
        cart.lines.map((l) => ({ categoryId: l.categoryId, price: l.lineTotal === null ? null : l.lineTotal - l.comboDiscount })),
        fee,
        { customerId: customer?.id, phone: input.phone || customer?.phone },
        s.timezone,
      )
    : null;
  const keep = coupon?.ok ? coupon.coupon.code : null;
  if (cart.cartId && keep !== cart.couponCode) await db.cart.update({ where: { id: cart.cartId }, data: { couponCode: keep } });

  const discount = coupon?.ok ? coupon.discount : 0;
  const designFee = cart.designFees;
  const totalBeforeCod = round(Math.max(0, subtotal + designFee - discount + fee));
  const cod = checkCod(s, t, method, totalBeforeCod, method === "pickup" ? null : pincode);
  const total = round(totalBeforeCod + (input.pay === "cod" && cod.ok ? cod.fee : 0));

  return {
    cart,
    coupon,
    calc: {
      delivery: method,
      subtotal,
      designFee,
      deliveryFee: fee,
      deliveryError,
      discount,
      couponOk: Boolean(coupon?.ok),
      couponCode: keep,
      couponDesc: coupon?.ok ? coupon.description : null,
      couponMessage: coupon?.message ?? "",
      cod,
      totalBeforeCod,
      total,
      hasQuote: cart.hasQuote,
      needsShipping: cart.needsShipping,
      fmt: {
        subtotal: formatInr(subtotal),
        designFee: formatInr(designFee),
        delivery: fee ? formatInr(fee) : t("free"),
        discount: `−${formatInr(discount)}`,
        codFee: formatInr(cod.fee),
        total: formatInr(total),
      },
    },
  };
}
