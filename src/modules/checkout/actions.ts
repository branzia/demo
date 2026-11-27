"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { createSession, currentCustomer } from "@/lib/auth/session";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { clearCart, resolveCart } from "@/modules/cart/service";
import { normalizePhone } from "@/modules/coupons/service";
import { placeOrder as createOrder, StockError, markRazorpayPaid } from "@/modules/orders/service";
import { canViewOrder, rememberOrder } from "@/modules/orders/access";
import { verifyPaymentSignature } from "@/modules/payments/razorpay";
import { calculateCheckout, paymentOptions, type CheckoutCalc, type CheckoutInput } from "./service";

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}

const str = (form: FormData, key: string, max = 255) => String(form.get(key) ?? "").trim().slice(0, max);

/** Live totals while the customer fills in the checkout form. */
export async function quoteCheckout(input: CheckoutInput): Promise<CheckoutCalc | null> {
  if (!rateLimit(`co-quote:${await clientIp()}`, 120, 60).ok) return null;
  const clean: CheckoutInput = Object.fromEntries(Object.entries(input ?? {}).map(([k, v]) => [k, String(v ?? "").slice(0, 60)]));
  return (await calculateCheckout(clean)).calc;
}

export type PlaceOrderState = { error?: string; field?: string; at?: number };

/** Place the order from the checkout form, then go to payment or the thank-you page. */
export async function placeOrder(_prev: PlaceOrderState, form: FormData): Promise<PlaceOrderState> {
  const t = await getTranslator();
  const fail = (error: string, field?: string): PlaceOrderState => ({ error, field, at: Date.now() });
  if (!rateLimit(`co-place:${await clientIp()}`, 10, 60).ok) return fail(t("too_many"));

  const cart = await resolveCart();
  // Something sold out while they were filling in the form: show the cart rather than order less than they saw.
  if (cart.removed.length || cart.adjusted.length) redirect("/cart?changed=1");
  if (!cart.lines.length) redirect("/cart");

  const s = await getSettings();
  const user = await currentCustomer();
  const payments = paymentOptions(s);

  const name = str(form, "name", 120);
  const phone = normalizePhone(str(form, "phone", 20));
  const email = str(form, "email", 191).toLowerCase();
  const company = str(form, "company", 191);
  const gstin = str(form, "gstin", 20).toUpperCase();
  const pay = str(form, "pay", 20);
  const input: CheckoutInput = {
    delivery: str(form, "delivery", 20),
    pay,
    pincode: str(form, "pincode", 6),
    addressId: user ? str(form, "address_id", 12) : "",
    coupon: str(form, "coupon", 40),
    phone,
  };

  if (name.length < 2) return fail(t("required_name"), "name");
  if (phone.length !== 10) return fail(t("required_phone"), "phone");
  if (email && !z.email().safeParse(email).success) return fail(t("invalid_email"), "email");
  if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) return fail(t("invalid_gstin"), "gstin");
  if (!payments.length) return fail(t("no_payment_methods"));
  if (!payments.includes(pay as never)) return fail(t("choose_payment"), "pay");

  const { calc } = await calculateCheckout(input, cart);
  if (calc.deliveryError) return fail(calc.deliveryError, "pincode");
  if (input.coupon && !calc.couponOk) return fail(calc.couponMessage, "coupon");
  if (pay === "cod" && !calc.cod.ok) return fail(calc.cod.reason, "pay");
  if (pay === "shop" && calc.delivery !== "pickup") return fail(t("only_pickup"), "pay");

  // Address
  let address: { name: string; phone: string; line: string; city: string | null; state: string | null; pincode: string } | null = null;
  const savedAddressId = Number(input.addressId) || 0;
  if (calc.delivery !== "pickup" && cart.needsShipping) {
    const saved = user && savedAddressId ? await db.address.findFirst({ where: { id: savedAddressId, customerId: user.id } }) : null;
    address = saved
      ? { name: saved.name || name, phone: saved.phone || phone, line: saved.line, city: saved.city, state: saved.state, pincode: saved.pincode }
      : { name, phone, line: str(form, "address", 500), city: str(form, "city", 80) || null, state: null, pincode: input.pincode ?? "" };
    if (!address.line || !/^\d{6}$/.test(address.pincode)) return fail(t("required_address"), "address");
  }

  let newAccountId = null as number | null;
  let order;
  try {
    order = await createOrder(async (tx) => {
      // Customer account by phone. A guest using a number that already has an account
      // gets the order linked to it, but is NOT signed in and cannot change that account.
      let customer = user ?? (await tx.customer.findUnique({ where: { phone } }));
      if (!customer) {
        customer = await tx.customer.create({ data: { name, phone } });
        newAccountId = customer.id;
      }
      if (user || newAccountId) {
        const emailFree = email && !(await tx.customer.findFirst({ where: { email, id: { not: customer.id } }, select: { id: true } }));
        await tx.customer.update({
          where: { id: customer.id },
          data: { name, ...(company && { company }), ...(gstin && { gstin }), ...(emailFree && { email }) },
        });
        if (address && !(user && savedAddressId)) {
          const hasAny = await tx.address.count({ where: { customerId: customer.id } });
          await tx.address.create({
            data: { customerId: customer.id, label: str(form, "address_label", 40) || "Home", name, phone, line: address.line, city: address.city, pincode: address.pincode, isDefault: !hasAny },
          });
        }
      }
      const codFee = pay === "cod" ? calc.cod.fee : 0;
      return {
        customerId: customer.id,
        customerName: name,
        phone,
        email: email || null,
        company: company || null,
        gstin: gstin || null,
        subtotal: calc.subtotal,
        couponCode: calc.couponOk ? calc.couponCode : null,
        discount: calc.discount,
        deliveryMethod: calc.delivery,
        deliveryFee: calc.deliveryFee,
        codFee,
        designFee: calc.designFee,
        total: Math.round((calc.totalBeforeCod + codFee) * 100) / 100,
        hasQuote: calc.hasQuote,
        address: address ?? undefined,
        paymentMethod: pay as never,
        paymentStatus: "pending",
        source: "web",
      };
    }, cart.lines);
  } catch (e) {
    if (e instanceof StockError) redirect("/cart?changed=1");
    throw e;
  }

  if (cart.cartId) await clearCart(cart.cartId);
  // Brand-new customer: keep them signed in on this device.
  if (newAccountId) await createSession("CUSTOMER", newAccountId);
  await rememberOrder(order.number);
  revalidatePath("/", "layout");

  if (order.paymentMethod === "razorpay" && Number(order.total) > 0) redirect(`/order/${order.number}/pay`);
  redirect(`/order/${order.number}/thanks`);
}

/** Checkout.js returned: check the signature and mark the order paid. */
export async function verifyRazorpayPayment(number: string, r: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }): Promise<void> {
  const order = await db.order.findUnique({ where: { number: String(number) } });
  if (!order || !(await canViewOrder(order))) redirect("/");
  const ok =
    order.razorpayOrderId &&
    String(r?.razorpay_order_id) === order.razorpayOrderId &&
    verifyPaymentSignature(order.razorpayOrderId, String(r?.razorpay_payment_id), String(r?.razorpay_signature));
  if (!ok) redirect(`/order/${order.number}/thanks?pay=failed`);
  await markRazorpayPaid(order.id, String(r.razorpay_payment_id));
  redirect(`/order/${order.number}/thanks?pay=done`);
}
