import Link from "next/link";
import type { Coupon, OrderStatusHistory } from "@/generated/prisma/client";
import type { DeliveryMethod, OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import type { MessageKey } from "@/modules/storefront/messages";
import type { Translator } from "@/modules/storefront/i18n";
import { formatInr } from "@/modules/catalog/pricing";
import { STATUS_BADGE, flowIndex, fmtDate, fmtShort, itemsLine, orderFlow, paymentBadge, paymentStateKey } from "@/modules/customers/orders";
import { CopyCode } from "./copy-code";

/** Account-page building blocks (server components), matching the original shop's account screens. */

export function StatusBadge({ t, status }: { t: Translator; status: OrderStatus }) {
  return <span className={`sbadge sb-${STATUS_BADGE[status]}`}>{t(`status_${status}`)}</span>;
}

export function PaymentBadges({ t, method, status }: { t: Translator; method: PaymentMethod; status: PaymentStatus }) {
  return (
    <>
      <span className="sbadge sb-gray">{t(`pay_short_${method}`)}</span> <span className={`sbadge sb-${paymentBadge(status)}`}>{t(paymentStateKey(method, status))}</span>
    </>
  );
}

type TrackOrder = { status: OrderStatus; deliveryMethod: DeliveryMethod; updatedAt: Date };

/** Progress tracker. `mini` = dots only (order list). */
export function Track({
  t,
  other,
  order,
  hasProof,
  history = [],
  mini = false,
}: {
  t: Translator;
  other?: (key: MessageKey) => string | null;
  order: TrackOrder;
  hasProof: boolean;
  history?: Pick<OrderStatusHistory, "status" | "createdAt">[];
  mini?: boolean;
}) {
  if (order.status === "cancelled") return mini ? null : <div className="cancel-note">{t("acc_cancelled_on", { date: fmtDate(order.updatedAt) })}</div>;

  const steps = orderFlow(order, hasProof);
  const cur = flowIndex(steps, order.status);
  return (
    <ol className={mini ? "track mini" : "track"} style={{ "--steps": steps.length } as React.CSSProperties}>
      {steps.map((s, i) => {
        const done = i < cur;
        const at = mini ? null : history.filter((h) => h.status === s).at(-1);
        const alt = mini ? null : other?.(`status_${s}`);
        return (
          <li key={s} className={done ? "done" : i === cur ? "now" : undefined}>
            <span className="dot">{done ? "✓" : i + 1}</span>
            {!mini && (
              <>
                <b>{t(`status_${s}`)}</b>
                {alt && <small className="text-primary-800">{alt}</small>}
                <small>{at ? fmtShort(at.createdAt) : ""}</small>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

type RowOrder = {
  number: string;
  createdAt: Date;
  total: unknown;
  hasQuote: boolean;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  items: { name: string }[];
};

export function OrdersTable({ t, orders }: { t: Translator; orders: RowOrder[] }) {
  const href = (o: RowOrder) => `/account/orders/${o.number}`;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            {(["acc_th_order", "acc_th_date", "acc_th_items", "acc_th_total", "acc_th_payment", "acc_th_status"] as const).map((k) => (
              <th key={k}>{t(k)}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.number}>
              <td>
                <Link href={href(o)} className="font-bold text-secondary">
                  {o.number}
                </Link>
              </td>
              <td>{fmtDate(o.createdAt)}</td>
              <td className="clip">{itemsLine(o.items)}</td>
              <td>
                <b>{formatInr(o.total as number)}</b>
                {o.hasQuote && <small> {t("acc_plus_quote")}</small>}
              </td>
              <td>
                <PaymentBadges t={t} method={o.paymentMethod} status={o.paymentStatus} />
              </td>
              <td>
                <StatusBadge t={t} status={o.status} />
              </td>
              <td>
                <Link href={href(o)} className="acc-link no-underline">
                  {t("acc_view")}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One coupon "ticket". */
export function CouponTicket({ t, c, describe }: { t: Translator; c: Coupon; describe: string }) {
  const value = Number(c.value);
  const big = c.type === "percent" ? `${value % 1 ? value.toFixed(2).replace(/0+$/, "") : value}%` : c.type === "fixed" ? formatInr(value) : t("acc_free_w");
  const expires = c.expiresAt ? t("acc_valid_till", { date: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(c.expiresAt) }) : "";
  return (
    <div className="coupon">
      <div className="cp-left">
        <b>{big}</b>
        <small>{c.type === "free_delivery" ? t("acc_delivery_w") : t("acc_off")}</small>
      </div>
      <div className="cp-right">
        <code className="cp-code">{c.code}</code>
        {c.description && <p>{c.description}</p>}
        <small>
          {describe}
          {expires}
          {c.firstOrderOnly ? t("acc_first_only") : ""}
        </small>
        <CopyCode code={c.code} label={t("acc_copy_code")} done={t("acc_copied")} />
      </div>
    </div>
  );
}

/** Success / error line shown at the top of an account page. */
export function Flash({ text, ok = true }: { text: string | null; ok?: boolean }) {
  if (!text) return null;
  return (
    <p className={ok ? "form-ok" : "form-error"} role="status" style={{ marginBottom: 0 }}>
      {text}
    </p>
  );
}
