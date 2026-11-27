import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import { getOtherTranslator, getTranslator } from "@/modules/storefront/i18n";
import { waLink } from "@/modules/storefront/content";
import { formatInr } from "@/modules/catalog/pricing";
import { DELIVERY_LABEL } from "@/modules/orders/status";
import { requireCustomer } from "@/modules/customers/session";
import { cancelOrder, reorder, respondToProof } from "@/modules/customers/account-actions";
import { addressLine, canCancel, codDue, fmtDateTime, fmtShort } from "@/modules/customers/orders";
import { Flash, PaymentBadges, StatusBadge, Track } from "@/components/store/account-bits";
import { ConfirmButton } from "@/components/store/confirm-button";
import { WhatsAppIcon } from "@/components/store/icons";
import { ProofReply } from "./proof-reply";

export async function generateMetadata({ params }: PageProps<"/account/orders/[number]">): Promise<Metadata> {
  const [{ number }, t] = await Promise.all([params, getTranslator()]);
  return { title: t("acc_order_t", { number }) };
}

const FLASH = {
  proof_approved: ["acc_proof_approved", true],
  changes_sent: ["acc_changes_sent", true],
  changes_required: ["acc_changes_required", false],
  cancelled: ["acc_cancelled_ok", true],
  cannot_cancel: ["acc_cannot_cancel", false],
} as const;

export default async function AccountOrder({ params, searchParams }: PageProps<"/account/orders/[number]">) {
  const [{ number }, sp] = await Promise.all([params, searchParams]);
  const me = await requireCustomer(`/account/orders/${encodeURIComponent(number)}`);
  const order = await db.order.findFirst({
    where: { number, customerId: me.id },
    include: {
      items: { orderBy: { id: "asc" }, include: { product: { select: { image: true, slug: true } } } },
      history: { orderBy: { id: "asc" } },
      proofs: { orderBy: { id: "desc" } },
    },
  });
  if (!order) notFound();

  const [s, t, other] = await Promise.all([getSettings(), getTranslator(), getOtherTranslator()]);
  const proof = order.proofs[0];
  const canRespond = Boolean(proof && proof.status === "pending" && order.status === "proof_sent");
  const paid = order.paymentStatus === "paid";
  const flash = typeof sp.msg === "string" && sp.msg in FLASH ? FLASH[sp.msg as keyof typeof FLASH] : null;
  const proofUrl = (id: number) => `/account/orders/${order.number}/proof/${id}`;
  const isPdf = (p: string) => p.toLowerCase().endsWith(".pdf");
  const proofStatus = { pending: ["acc_proof_pending", "warning"], approved: ["acc_proof_approved_s", "success"], changes_requested: ["acc_proof_changes_s", "gray"] } as const;

  return (
    <>
      <nav className="crumbs">
        <Link href="/account/orders">{t("acc_nav_orders")}</Link> / {order.number}
      </nav>
      {flash && <Flash text={t(flash[0])} ok={flash[1]} />}

      <header className="acc-head">
        <div>
          <h1>
            {t("acc_order_t", { number: order.number })} <StatusBadge t={t} status={order.status} />
          </h1>
          <p>{t("acc_placed_on", { date: fmtDateTime(order.createdAt) })}</p>
        </div>
        <div className="head-actions">
          {canRespond && (
            <form action={respondToProof}>
              <input type="hidden" name="number" value={order.number} />
              <input type="hidden" name="action" value="approve" />
              <button className="btn btn-primary btn-sm">{t("acc_approve_proof_btn")}</button>
            </form>
          )}
          <form action={reorder}>
            <input type="hidden" name="number" value={order.number} />
            <button className="btn btn-ghost btn-sm">{t("acc_reorder")}</button>
          </form>
          <a className="btn btn-ghost btn-sm" href={`/account/orders/${order.number}/invoice`}>
            {t("acc_invoice")}
          </a>
        </div>
      </header>

      <div className="acc-card">
        {order.status !== "cancelled" && (
          <p className="mb-3">
            <b>{t(`status_${order.status}`)}.</b> {t(`hint_${order.status}`)}
          </p>
        )}
        <Track t={t} other={other} order={order} hasProof={order.proofs.length > 0} history={order.history} />
      </div>

      {proof && (
        <div className="acc-card scroll-mt-28" id="proof">
          <div className="card-head">
            <h3>{t("acc_design_proof")}</h3>
            <span className={`sbadge sb-${proofStatus[proof.status][1]}`}>{t(proofStatus[proof.status][0])}</span>
          </div>
          <a href={proofUrl(proof.id)} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl border border-line bg-white">
            {isPdf(proof.filePath) ? (
              <span className="flex items-center gap-2 p-4 font-bold text-secondary">📄 {t("acc_open_file")}</span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={proofUrl(proof.id)} alt={t("acc_design_proof")} className="max-h-[460px] w-full object-contain" />
            )}
          </a>
          {proof.note && (
            <p className="mt-3 text-sm">
              <b>{t("acc_proof_note")}:</b> {proof.note}
            </p>
          )}
          {proof.customerComment && <p className="mt-2 text-sm text-muted">“{proof.customerComment}”</p>}
          {canRespond && (
            <ProofReply
              number={order.number}
              action={respondToProof}
              startOpen={sp.changes === "1"}
              t={{ approve: t("acc_approve"), changes: t("acc_request_changes"), placeholder: t("acc_changes_ph"), cancel: t("acc_cancel") }}
            />
          )}
          {order.proofs.length > 1 && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-muted">{t("acc_earlier_proofs", { n: order.proofs.length - 1 })}</summary>
              <ul className="mt-2 space-y-1">
                {order.proofs.slice(1).map((p) => (
                  <li key={p.id}>
                    <a href={proofUrl(p.id)} target="_blank" rel="noopener" className="text-secondary underline">
                      {fmtShort(p.createdAt)}
                    </a>{" "}
                    — {t(proofStatus[p.status][0])}
                    {p.customerComment ? ` · “${p.customerComment}”` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <div className="acc-2col">
        <div className="acc-card">
          <div className="card-head">
            <h3>{t("acc_items")}</h3>
          </div>
          {order.items.map((i) => (
            <div className="li-row" key={i.id}>
              {i.product?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.product.image} alt="" />
              ) : (
                <span style={{ width: 56, height: 44, borderRadius: 8, background: "var(--color-surface)", display: "block" }} />
              )}
              <div>
                <b>{i.product?.slug ? <Link href={`/p/${i.product.slug}`}>{i.name}</Link> : i.name}</b>
                <small>
                  {i.quantity > 1 ? `${t("quantity")}: ${i.quantity}` : ""}
                  {i.quantity > 1 && i.summary ? " · " : ""}
                  {i.summary}
                </small>
                {i.notes && (
                  <small>
                    {t("notes")}: {i.notes}
                  </small>
                )}
              </div>
              <b className="whitespace-nowrap">{i.price === null ? t("quote") : formatInr(i.price)}</b>
            </div>
          ))}
          <div className="totals mt-2.5">
            <div className="row">
              <span>{t("subtotal")}</span>
              <b>{formatInr(order.subtotal)}</b>
            </div>
            {Number(order.designFee) > 0 && (
              <div className="row">
                <span>{t("design_fee")}</span>
                <b>{formatInr(order.designFee)}</b>
              </div>
            )}
            {Number(order.discount) > 0 && (
              <div className="row discount">
                <span>
                  {t("coupon")} ({order.couponCode})
                </span>
                <b>−{formatInr(order.discount)}</b>
              </div>
            )}
            <div className="row">
              <span>{t("delivery")}</span>
              <b>{Number(order.deliveryFee) ? formatInr(order.deliveryFee) : t("free")}</b>
            </div>
            {Number(order.codFee) > 0 && (
              <div className="row">
                <span>{t("cod_handling")}</span>
                <b>{formatInr(order.codFee)}</b>
              </div>
            )}
            <div className="row total">
              <span>{t("total")}</span>
              <b>
                {formatInr(order.total)}
                {order.hasQuote ? ` ${t("acc_plus_quote")}` : ""}
              </b>
            </div>
          </div>
        </div>

        <div className="acc-stack">
          <div className="acc-card">
            <h3>{t("payment")}</h3>
            <p>
              {order.paymentMethod === "upi" && order.proofs.length > 0 ? t("pay_upi_proof") : t(`pay_${order.paymentMethod}`)}
              <br />
              <PaymentBadges t={t} method={order.paymentMethod} status={order.paymentStatus} />
            </p>
            {codDue(order) && <p className="mt-2 text-sm text-muted">{t("acc_keep_ready", { amount: formatInr(order.total) })}</p>}
            {(order.paymentMethod === "upi" || order.paymentMethod === "bank") && !paid && order.status !== "cancelled" && (
              <div className="mt-2 text-sm">
                {order.paymentMethod === "upi" && s.upi_id && (
                  <p>
                    {t("upi_label")} <b>{s.upi_id}</b>
                  </p>
                )}
                {order.paymentMethod === "bank" && s.bank_account_no && (
                  <p>{t("bank_line", { bank: s.bank_name, name: s.bank_account_name, number: s.bank_account_no, ifsc: s.bank_ifsc })}</p>
                )}
              </div>
            )}
            {order.paymentMethod === "razorpay" && !paid && order.status !== "cancelled" && Number(order.total) > 0 && (
              <Link href={`/order/${order.number}/pay`} className="btn btn-primary btn-sm mt-3 w-full">
                {t("pay_online_retry")}
              </Link>
            )}
          </div>

          <div className="acc-card">
            <h3>{order.deliveryMethod === "pickup" ? t("acc_pickup") : t("delivery")}</h3>
            <p>{t(`delivery_${order.deliveryMethod}`) || DELIVERY_LABEL[order.deliveryMethod]}</p>
            <p className="mt-1 text-sm text-muted" style={{ whiteSpace: "pre-line" }}>
              {addressLine(order.address) ?? s.address}
            </p>
            {order.courierAwb && (
              <>
                <p className="mt-3 text-sm">
                  {t("acc_courier")}: <b>{order.courierName}</b>
                </p>
                <p className="text-sm">
                  {t("acc_tracking_no")}: <b className="font-mono">{order.courierAwb}</b>
                  {order.courierStatus ? ` · ${order.courierStatus}` : ""}
                </p>
                {order.courierTrackingUrl && (
                  <a href={order.courierTrackingUrl} target="_blank" rel="noopener" className="btn btn-ghost btn-sm mt-3 w-full">
                    {t("acc_track_parcel")}
                  </a>
                )}
              </>
            )}
          </div>

          <div className="acc-card">
            <h3>{t("acc_need_help")}</h3>
            <a className="btn btn-wa btn-sm w-full" href={waLink(s, t("acc_order_q_msg", { number: order.number }))} target="_blank" rel="noopener">
              <WhatsAppIcon size={16} /> {t("acc_chat_order")}
            </a>
            {canCancel(order) && (
              <form action={cancelOrder} className="mt-3">
                <input type="hidden" name="number" value={order.number} />
                <ConfirmButton className="acc-link danger" message={t("acc_cancel_confirm")}>
                  {t("acc_cancel_order")}
                </ConfirmButton>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="acc-card">
        <div className="card-head">
          <h3>{t("acc_activity")}</h3>
        </div>
        <ul className="timeline">
          {[...order.history].reverse().map((h) => (
            <li key={h.id}>
              <b>{t(`status_${h.status}`)}</b>
              {h.note ? ` · ${h.note}` : ""}
              <small>
                {fmtDateTime(h.createdAt)}
                {h.by ? ` · ${h.by}` : ""}
              </small>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
