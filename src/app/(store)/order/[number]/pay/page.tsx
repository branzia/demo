import { themeColors } from "@/modules/settings/theme-colors";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import { canViewOrder } from "@/modules/orders/access";
import { paymentWindowOver, setOrderStatus } from "@/modules/orders/service";
import { createRazorpayOrder, razorpayConfigured, razorpayKeyId, RazorpayError } from "@/modules/payments/razorpay";
import { getTranslator } from "@/modules/storefront/i18n";
import { formatInr } from "@/modules/catalog/pricing";
import { RazorpayButton } from "./razorpay-button";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

export default async function PayPage({ params }: PageProps<"/order/[number]/pay">) {
  const { number } = await params;
  const order = await db.order.findUnique({ where: { number } });
  if (!order) notFound();
  if (!(await canViewOrder(order))) forbidden();

  const [s, t] = await Promise.all([getSettings(), getTranslator()]);
  const thanks = `/order/${order.number}/thanks`;
  if (order.paymentStatus === "paid" || order.paymentMethod !== "razorpay" || Number(order.total) <= 0) redirect(thanks);

  // Payment window over: cancel now (the worker also does this every few minutes) and put the stock back.
  if (paymentWindowOver(order, Number(s.unpaid_cancel_minutes || 0))) {
    await setOrderStatus(order.id, "cancelled", `Online payment not completed within ${s.unpaid_cancel_minutes} minutes`, "System");
    redirect(`${thanks}?pay=expired`);
  }
  if (order.status === "cancelled") redirect(`${thanks}?pay=expired`);
  if (!razorpayConfigured()) redirect(`${thanks}?pay=error`);

  let rzpOrderId: string;
  try {
    rzpOrderId = await createRazorpayOrder(order);
  } catch (e) {
    if (e instanceof RazorpayError) redirect(`${thanks}?pay=error`);
    throw e;
  }

  const amount = formatInr(order.total);
  return (
    <section className="wrap py-16 text-center">
      <h1 className="text-3xl! text-secondary-800">{t("pay_now", { amount })}</h1>
      <p className="mt-2 text-muted">{t("order_label", { number: order.number })}</p>
      <RazorpayButton
        label={t("pay_online_retry")}
        options={{
          key: razorpayKeyId(),
          order_id: rzpOrderId,
          amount: Math.round(Number(order.total) * 100),
          currency: "INR",
          name: s.store_name,
          description: `Order ${order.number}`,
          image: s.logo || undefined,
          prefill: { name: order.customerName, contact: `+91${order.phone}`, email: order.email ?? "" },
          theme: { color: themeColors(s).secondary },
        }}
        number={order.number}
      />
      <p className="mt-6">
        <Link href={thanks} className="text-secondary underline">
          {t("track_order")}
        </Link>
      </p>
    </section>
  );
}
