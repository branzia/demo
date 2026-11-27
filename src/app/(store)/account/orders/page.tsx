import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getTranslator } from "@/modules/storefront/i18n";
import { formatInr } from "@/modules/catalog/pricing";
import { requireCustomer } from "@/modules/customers/session";
import { fmtDate, itemsLine, paymentStateKey } from "@/modules/customers/orders";
import { StatusBadge, Track } from "@/components/store/account-bits";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("acc_nav_orders") };
}

const PER_PAGE = 10;

const TABS = {
  all: {},
  active: { status: { notIn: ["delivered", "cancelled"] } },
  delivered: { status: "delivered" },
  cancelled: { status: "cancelled" },
} satisfies Record<string, Prisma.OrderWhereInput>;
type Tab = keyof typeof TABS;

export default async function AccountOrders({ searchParams }: PageProps<"/account/orders">) {
  const me = await requireCustomer("/account/orders");
  const [t, sp] = await Promise.all([getTranslator(), searchParams]);
  const tab: Tab = typeof sp.tab === "string" && sp.tab in TABS ? (sp.tab as Tab) : "all";
  const page = Math.max(1, Math.floor(Number(sp.page) || 1));

  const mine = (w: Prisma.OrderWhereInput): Prisma.OrderWhereInput => ({ customerId: me.id, ...w });
  const [counts, orders] = await Promise.all([
    Promise.all((Object.keys(TABS) as Tab[]).map(async (k) => [k, await db.order.count({ where: mine(TABS[k]) })] as const)).then(Object.fromEntries) as Promise<Record<Tab, number>>,
    db.order.findMany({
      where: mine(TABS[tab]),
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { items: { select: { name: true }, orderBy: { id: "asc" } }, _count: { select: { proofs: true } } },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(counts[tab] / PER_PAGE));
  const href = (k: Tab, p = 1) => {
    const q = new URLSearchParams();
    if (k !== "all") q.set("tab", k);
    if (p > 1) q.set("page", String(p));
    return `/account/orders${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <header className="acc-head">
        <div>
          <h1>{t("acc_nav_orders")}</h1>
          <p>{t("acc_orders_lead")}</p>
        </div>
      </header>

      <nav className="tabs" aria-label={t("acc_nav_orders")}>
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link key={k} href={href(k)} className={tab === k ? "on" : undefined} aria-current={tab === k ? "page" : undefined}>
            {t(`acc_tab_${k}`)} <span>{counts[k]}</span>
          </Link>
        ))}
      </nav>

      <div className="order-list">
        {orders.length ? (
          orders.map((o) => (
            <Link key={o.id} className="order-card" href={`/account/orders/${o.number}`}>
              <div className="oc-top">
                <b>{o.number}</b>
                <StatusBadge t={t} status={o.status} />
              </div>
              <p className="oc-items">{itemsLine(o.items)}</p>
              <div className="oc-meta">
                <span>{fmtDate(o.createdAt)}</span>
                <span>
                  {t(`pay_short_${o.paymentMethod}`)} · {t(paymentStateKey(o.paymentMethod, o.paymentStatus))}
                </span>
                <b>
                  {formatInr(o.total)}
                  {o.hasQuote ? ` ${t("acc_plus_quote")}` : ""}
                </b>
              </div>
              <Track t={t} order={o} hasProof={o._count.proofs > 0} mini />
            </Link>
          ))
        ) : (
          <div className="acc-card empty-state">
            <p className="mb-3">{counts.all ? t("acc_no_orders_here") : t("acc_no_orders")}</p>
            {!counts.all && (
              <Link className="btn btn-primary btn-sm" href="/#categories">
                {t("start_shopping")}
              </Link>
            )}
          </div>
        )}
      </div>

      {pages > 1 && (
        <nav className="row-btns" style={{ justifyContent: "space-between" }} aria-label="Pages">
          {page > 1 ? (
            <Link className="btn btn-ghost btn-sm" href={href(tab, page - 1)}>
              {t("acc_prev")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted">{t("acc_page", { n: page, total: pages })}</span>
          {page < pages ? (
            <Link className="btn btn-ghost btn-sm" href={href(tab, page + 1)}>
              {t("acc_next")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
