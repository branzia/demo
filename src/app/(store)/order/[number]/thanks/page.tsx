import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/auth/session";
import { getSettings } from "@/modules/settings/service";
import { canViewOrder } from "@/modules/orders/access";
import { DELIVERY_LABEL, PAYMENT_LABEL } from "@/modules/orders/status";
import { getTranslator } from "@/modules/storefront/i18n";
import { waLink } from "@/modules/storefront/content";
import { formatInr } from "@/modules/catalog/pricing";
import { WhatsAppIcon } from "@/components/store/icons";

export const metadata: Metadata = { title: "Order placed", robots: { index: false } };

type AddressJson = { line?: string; city?: string | null; pincode?: string } | null;

export default async function ThanksPage({ params, searchParams }: PageProps<"/order/[number]/thanks">) {
  const [{ number }, sp] = await Promise.all([params, searchParams]);
  const order = await db.order.findUnique({ where: { number }, include: { items: { orderBy: { id: "asc" } } } });
  if (!order) notFound();
  if (!(await canViewOrder(order))) forbidden();

  const [s, t, customer] = await Promise.all([getSettings(), getTranslator(), currentCustomer()]);
  const m = order.paymentMethod;
  const paid = order.paymentStatus === "paid";
  const total = formatInr(order.total);
  const addr = order.address as AddressJson;
  const addressLine = addr ? [addr.line, addr.city, addr.pincode].filter(Boolean).join(", ") : "";

  const waText = [
    `🛒 *New order ${order.number}*`,
    "",
    ...order.items.map(
      (i, n) => `${n + 1}. *${i.name}*${i.quantity > 1 ? ` × ${i.quantity}` : ""}${i.summary ? `\n   ${i.summary}` : ""}${i.notes ? `\n   Notes: ${i.notes}` : ""}\n   ${i.price === null ? "Price on request" : formatInr(i.price)}`,
    ),
    "",
    `Subtotal: ${formatInr(order.subtotal)}`,
    Number(order.designFee) ? `Design fee: +${formatInr(order.designFee)}` : null,
    Number(order.discount) ? `Coupon ${order.couponCode}: −${formatInr(order.discount)}` : null,
    `Delivery: ${DELIVERY_LABEL[order.deliveryMethod]}${Number(order.deliveryFee) ? ` (+${formatInr(order.deliveryFee)})` : ""}`,
    Number(order.codFee) ? `COD handling: +${formatInr(order.codFee)}` : null,
    `*Total: ${total}*${order.hasQuote ? " + ask-for-price items" : ""}`,
    "",
    `Name: ${order.customerName}`,
    `Phone: ${order.phone}`,
    order.company ? `Business: ${order.company}` : null,
    addressLine ? `Address: ${addressLine}` : null,
    `Payment: ${PAYMENT_LABEL[m]}`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  const flash =
    sp.pay === "done"
      ? { ok: true, text: t("pay_online_done") }
      : sp.pay === "failed"
        ? { ok: false, text: t("pay_failed") }
        : sp.pay === "expired"
          ? { ok: false, text: t("payment_window_over") }
          : sp.pay === "error"
            ? { ok: false, text: t("pay_start_failed") }
            : null;

  const trackHref = customer && order.customerId === customer.id ? `/account/orders/${order.number}` : `/login?next=/account/orders/${order.number}`;
  const payAfter = s.feature_proofs ? t("pay_after_proof") : t("pay_after");

  return (
    <section className="wrap py-12 text-center">
      {flash && (
        <p className={`mx-auto mb-6 max-w-lg rounded-xl border px-4 py-3 text-sm ${flash.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800"}`} role="status">
          {flash.text}
        </p>
      )}
      <div className="mx-auto mb-4 grid h-[72px] w-[72px] place-items-center rounded-full bg-wa text-4xl text-white">✓</div>
      <h1 className="text-3xl! text-secondary-800 sm:text-4xl!">{t("thanks", { number: order.number })}</h1>
      <p className="mt-2">{t("thanks_contact", { phone: order.phone })}</p>
      <a className="btn btn-wa mt-5" href={waLink(s, waText)} target="_blank" rel="noopener">
        <WhatsAppIcon size={18} /> {t("send_order_wa")}
      </a>

      <div className="card mx-auto my-6 max-w-lg p-5 text-left">
        <div className="flex justify-between border-b border-dashed border-line py-1.5">
          <span>{t("total")}</span>
          <b>
            {total}
            {order.hasQuote ? t("plus_quote") : ""}
          </b>
        </div>
        {Number(order.discount) > 0 && (
          <div className="flex justify-between border-b border-dashed border-line py-1.5">
            <span>{t("you_saved_code", { code: order.couponCode ?? "" })}</span>
            <b className="text-green-700">−{formatInr(order.discount)}</b>
          </div>
        )}
        <h3 className="mt-4 text-xl! text-secondary-800">
          {t("payment")} · {m === "upi" && s.feature_proofs ? t("pay_upi_proof") : t(`pay_${m}`)}
        </h3>
        <div className="mt-2 space-y-2 text-[0.95rem]">
          {m === "cod" && (
            <>
              <p>{t("pay_cod_text", { amount: total, quote: order.hasQuote ? t("plus_quote_items") : "" })}</p>
              {s.cod_note && <p className="text-sm text-muted">{s.cod_note}</p>}
            </>
          )}
          {m === "shop" && <p>{t("pay_shop_text", { amount: total })}</p>}
          {m === "upi" && (
            <>
              <p className="font-bold">{payAfter}</p>
              {s.upi_id && (
                <p>
                  {t("upi_label")} <b>{s.upi_id}</b>
                </p>
              )}
            </>
          )}
          {m === "bank" && (
            <>
              <p className="font-bold">{payAfter}</p>
              {s.bank_account_no && (
                <p className="text-sm">{t("bank_line", { bank: s.bank_name, name: s.bank_account_name, number: s.bank_account_no, ifsc: s.bank_ifsc })}</p>
              )}
            </>
          )}
          {m === "razorpay" &&
            (paid ? (
              <p className="font-bold text-green-700">{t("pay_online_done")}</p>
            ) : order.status === "cancelled" ? (
              <p>{t("payment_window_over")}</p>
            ) : (
              <>
                <p>{t("pay_online_pending")}</p>
                <Link href={`/order/${order.number}/pay`} className="btn btn-primary btn-sm">
                  {t("pay_online_retry")}
                </Link>
              </>
            ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        <Link className="btn btn-primary" href={trackHref}>
          {t("track_order")}
        </Link>
        <Link className="btn btn-ghost" href="/#categories">
          {t("continue_shop")}
        </Link>
      </div>
    </section>
  );
}
