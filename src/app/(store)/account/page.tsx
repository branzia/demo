import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getTranslator } from "@/modules/storefront/i18n";
import { liveOfferCoupons } from "@/modules/coupons/service";
import { formatInr } from "@/modules/catalog/pricing";
import { requireCustomer } from "@/modules/customers/session";
import { respondToProof } from "@/modules/customers/account-actions";
import { codDue, firstName, fmtDate, isOpen, itemsLine } from "@/modules/customers/orders";
import { CouponTicket, Flash, OrdersTable } from "@/components/store/account-bits";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("acc_nav_dashboard") };
}

export default async function AccountDashboard({ searchParams }: PageProps<"/account">) {
  const me = await requireCustomer("/account");
  const [t, sp, orders, offers] = await Promise.all([
    getTranslator(),
    searchParams,
    db.order.findMany({
      where: { customerId: me.id },
      orderBy: { createdAt: "desc" },
      include: { items: { select: { name: true }, orderBy: { id: "asc" } }, proofs: { select: { status: true }, orderBy: { id: "desc" }, take: 1 } },
    }),
    liveOfferCoupons(),
  ]);

  const live = orders.filter((o) => o.status !== "cancelled");
  const awaiting = orders.filter((o) => o.status === "proof_sent" && o.proofs[0]?.status === "pending");
  const stats = {
    count: orders.length,
    active: live.filter((o) => isOpen(o.status)).length,
    spent: live.reduce((s, o) => s + Number(o.total), 0),
    cod: orders.filter(codDue).reduce((s, o) => s + Number(o.total), 0),
  };

  return (
    <>
      <Flash text={sp.msg === "reset" ? t("password_reset_done") : null} />
      <header className="acc-head">
        <div>
          <h1>{t("acc_hello", { name: firstName(me.name) })}</h1>
          <p>{t("acc_lead")}</p>
        </div>
        <Link className="btn btn-primary" href="/#categories">
          {t("acc_new_order")}
        </Link>
      </header>

      {awaiting.map((o) => (
        <div className="alert-card" key={o.id}>
          <div>
            <b>{t("acc_proof_ready", { number: o.number })}</b>
            <p>{t("acc_proof_ready_p", { items: itemsLine(o.items) })}</p>
          </div>
          <div className="row-btns">
            <form action={respondToProof}>
              <input type="hidden" name="number" value={o.number} />
              <input type="hidden" name="action" value="approve" />
              <button className="btn btn-primary btn-sm">{t("acc_approve_proof")}</button>
            </form>
            <Link className="btn btn-ghost btn-sm" href={`/account/orders/${o.number}?changes=1#proof`}>
              {t("acc_request_changes")}
            </Link>
          </div>
        </div>
      ))}

      <div className="stat-grid">
        <div className="stat">
          <span>{t("acc_total_orders")}</span>
          <b>{stats.count}</b>
          <small>{t("acc_since", { date: fmtDate(me.createdAt) })}</small>
        </div>
        <div className="stat">
          <span>{t("acc_in_progress")}</span>
          <b>{stats.active}</b>
          <small>{awaiting.length ? t("acc_awaiting", { n: awaiting.length }) : t("acc_nothing_waiting")}</small>
        </div>
        <div className="stat">
          <span>{t("acc_total_spent")}</span>
          <b>{formatInr(stats.spent)}</b>
          <small>{t("acc_excl_cancelled")}</small>
        </div>
        <div className="stat">
          <span>{t("acc_cod_payable")}</span>
          <b>{formatInr(stats.cod)}</b>
          <small>{t("acc_pay_on_delivery")}</small>
        </div>
      </div>

      <div className="acc-card">
        <div className="card-head">
          <h3>{t("acc_recent_orders")}</h3>
          <Link href="/account/orders">{t("acc_view_all")}</Link>
        </div>
        {orders.length ? (
          <OrdersTable t={t} orders={orders.slice(0, 5)} />
        ) : (
          <div className="empty-state">
            <p className="mb-3">{t("acc_no_orders")}</p>
            <Link className="btn btn-primary btn-sm" href="/#categories">
              {t("start_shopping")}
            </Link>
          </div>
        )}
      </div>

      {offers.length > 0 && (
        <div className="acc-card">
          <div className="card-head">
            <h3>{t("acc_offers_for_you")}</h3>
            <Link href="/account/offers">{t("acc_all_offers")}</Link>
          </div>
          <div className="coupon-grid">
            {offers.slice(0, 3).map(({ coupon, rules }) => (
              <CouponTicket key={coupon.id} t={t} c={coupon} describe={rules} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
