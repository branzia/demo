import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/auth/session";
import { resolveCart } from "@/modules/cart/service";
import { getSettings, deliveryOptions } from "@/modules/settings/service";
import { calculateCheckout, paymentOptions } from "@/modules/checkout/service";
import { liveOffers } from "@/modules/coupons/service";
import { getTranslator, pick } from "@/modules/storefront/i18n";
import { formatInr } from "@/modules/catalog/pricing";
import { CheckoutForm } from "./checkout-form";
import { CHECKOUT_TEXT } from "./checkout-text";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("checkout"), robots: { index: false } };
}

export default async function CheckoutPage() {
  const cart = await resolveCart();
  if (cart.removed.length || cart.adjusted.length) redirect("/cart?changed=1");
  if (!cart.lines.length) redirect("/cart");

  const [s, t, user, deliveries, offers] = await Promise.all([getSettings(), getTranslator(), currentCustomer(), deliveryOptions(), liveOffers()]);
  const addresses = user ? await db.address.findMany({ where: { customerId: user.id }, orderBy: [{ isDefault: "desc" }, { id: "desc" }] }) : [];
  const payments = paymentOptions(s);
  const defaultAddress = addresses[0] ? String(addresses[0].id) : "";

  const initial = {
    delivery: deliveries[0]?.id ?? "pickup",
    pay: (payments[0] ?? "") as string,
    addressId: defaultAddress,
    coupon: cart.couponCode ?? "",
    phone: user?.phone ?? "",
  };
  const { calc } = await calculateCheckout({ ...initial, pincode: "" }, cart);
  // Start on the first payment method the cart allows (COD rules, pay-at-shop needs pickup).
  initial.pay = payments.find((p) => !(p === "cod" && !calc.cod.ok) && !(p === "shop" && calc.delivery !== "pickup")) ?? initial.pay;

  const payLabel = (p: string) => (p === "upi" && s.feature_proofs ? t("pay_upi_proof") : t(`pay_${p}` as "pay_cod"));

  return (
    <section className="wrap py-8">
      <nav className="mb-2 text-sm text-muted">
        <Link href="/cart" className="hover:underline">
          {t("cart")}
        </Link>{" "}
        / {t("checkout")}
      </nav>
      <h1 className="mb-4 text-4xl! text-secondary-800">{t("checkout")}</h1>
      {!user && (
        <p className="mb-5 rounded-xl bg-secondary-100 px-4 py-2.5">
          {t("ordered_before")}{" "}
          <Link href="/login?next=/checkout" className="font-bold underline">
            {t("log_in")}
          </Link>{" "}
          {t("ordered_before_tail")}
        </p>
      )}

      <CheckoutForm
        t={pick(t, CHECKOUT_TEXT)}
        initial={{ ...initial, couponOk: calc.couponOk ? initial.coupon : "" }}
        initialCalc={calc}
        user={user ? { name: user.name, phone: user.phone ?? "", email: user.email ?? "", company: user.company ?? "", gstin: user.gstin ?? "" } : null}
        lines={cart.lines.map((l) => ({ key: l.key, name: l.qty > 1 ? `${l.name} × ${l.qty}` : l.name, price: l.lineTotal === null ? null : formatInr(l.lineTotal - l.comboDiscount) }))}
        deliveries={deliveries.map((d) => ({ id: d.id, label: t(`delivery_${d.id}`), fee: d.fee ? `+${formatInr(d.fee)}` : t("free") }))}
        payments={payments.map((p) => ({ id: p, label: payLabel(p) }))}
        addresses={addresses.map((a) => ({ id: String(a.id), label: `${a.label}: ${[a.line, a.city, a.pincode].filter(Boolean).join(", ")}` }))}
        offers={offers}
        codNote={s.cod_note}
        samplePrices={s.sample_prices}
        footNote={s.feature_proofs && cart.lines.some((l) => l.files.length || l.line.design) ? t("proof_first") : t("confirm_first")}
      />
    </section>
  );
}
