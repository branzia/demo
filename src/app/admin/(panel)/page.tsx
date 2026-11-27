import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import {
  ArrowRightIcon as ArrowRightMini,
  ArrowTopRightOnSquareIcon,
  PlusIcon,
  QrCodeIcon,
} from "@heroicons/react/20/solid";
import {
  BanknotesIcon,
  ChatBubbleLeftRightIcon,
  ClockIcon,
  DevicePhoneMobileIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  ShoppingBagIcon,
  TrophyIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import {
  dailySeries,
  dashboardSummary,
  latestQuotes,
  quoteCounts,
  recentOrders,
  statusCounts,
  topProducts,
} from "@/modules/insights/shop-insights";
import { DELIVERY_LABEL, ORDER_STATUS, QUOTE_STATUS, paymentLabel } from "@/modules/orders/status";
import { StatTile } from "@/components/admin/stat-tile";
import { cx, type Icon } from "@/components/ui";
import { SalesChart, WebsiteCard } from "./dashboard-widgets";

export const metadata: Metadata = { title: "Dashboard" };

const CARD = "rounded-2xl border border-black/6 bg-white/80 backdrop-blur-xl shadow-[0_1px_2px_rgba(23,33,31,0.05)]";
const inr = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");
const plural = (n: number, word: string) => `${word}${n === 1 ? "" : "s"}`;
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

function ago(d: Date) {
  const s = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
  const units: [number, string][] = [[31_536_000, "y"], [2_592_000, "mo"], [604_800, "w"], [86_400, "d"], [3600, "h"], [60, "m"]];
  for (const [secs, u] of units) if (s >= secs) return `${Math.floor(s / secs)}${u} ago`;
  return "just now";
}

const dayLabel = new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", timeZone: "Asia/Kolkata" });
const dayLong = new Intl.DateTimeFormat("en-IN", { weekday: "short", month: "short", day: "numeric", timeZone: "Asia/Kolkata" });

const STRIP_TONES = {
  amber: { box: "border-amber-200/80 bg-amber-50/80 hover:border-amber-300", badge: "bg-amber-100 text-amber-700", title: "text-amber-900", text: "text-amber-800/80", arrow: "text-amber-700" },
  rose: { box: "border-rose-200/80 bg-rose-50/80 hover:border-rose-300", badge: "bg-rose-100 text-rose-700", title: "text-rose-900", text: "text-rose-800/80", arrow: "text-rose-700" },
  indigo: { box: "border-indigo-200/80 bg-indigo-50/80 hover:border-indigo-300", badge: "bg-indigo-100 text-indigo-700", title: "text-indigo-900", text: "text-indigo-800/80", arrow: "text-indigo-700" },
  sky: { box: "border-sky-200/80 bg-sky-50/80 hover:border-sky-300", badge: "bg-sky-100 text-sky-700", title: "text-sky-900", text: "text-sky-800/80", arrow: "text-sky-700" },
  gray: { box: "border-gray-200/80 bg-gray-50/80 hover:border-gray-300", badge: "bg-gray-200/80 text-gray-700", title: "text-gray-900", text: "text-gray-500", arrow: "text-gray-500" },
};

type Strip = { url: string; tone: keyof typeof STRIP_TONES; icon: Icon; title: string; text: string };

export default async function DashboardPage({ searchParams }: PageProps<"/admin">) {
  const admin = await requireAdmin();
  const daysParam = Number((await searchParams).days);
  const days = [7, 14, 30].includes(daysParam) ? daysParam : 14;

  const settings = await getSettings();
  const [summary, statuses, quotes, series, recent, top, latest] = await Promise.all([
    dashboardSummary(),
    statusCounts(settings.feature_proofs),
    quoteCounts(),
    dailySeries(days),
    recentOrders(),
    topProducts(),
    latestQuotes(),
  ]);

  const h = await headers();
  const siteUrl = process.env.APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const greeting = summary.hour < 12 ? "Good morning" : summary.hour < 17 ? "Good afternoon" : "Good evening";
  const totalOrders = statuses.reduce((s, x) => s + x.count, 0);
  const totalQuotes = quotes.reduce((s, x) => s + x.count, 0);
  const topMax = Math.max(1, ...top.map((t) => t.lines));
  const change = summary.revenueChange;

  const strips: Strip[] = [];
  if (summary.action > 0)
    strips.push({ url: "/admin/orders?tab=action", tone: "amber", icon: ClockIcon, title: `${summary.action} ${plural(summary.action, "order")} waiting for you`, text: `${inr(summary.actionValue)} — confirm and start working on them` });
  if (settings.feature_proofs && summary.changesRequested > 0)
    strips.push({ url: "/admin/orders?tab=proof", tone: "rose", icon: PencilSquareIcon, title: `${summary.changesRequested} proof ${plural(summary.changesRequested, "change")} requested`, text: "Customers asked for edits — upload a new proof" });
  if (settings.feature_quotes && summary.newQuotes > 0)
    strips.push({ url: "/admin/quotes", tone: "indigo", icon: DocumentTextIcon, title: `${summary.newQuotes} new quote ${plural(summary.newQuotes, "request")}`, text: "Call or WhatsApp them with a price" });
  if (summary.codDueCount > 0)
    strips.push({ url: "/admin/orders", tone: "gray", icon: BanknotesIcon, title: `${inr(summary.codDue)} COD to collect`, text: `${summary.codDueCount} cash-on-delivery ${plural(summary.codDueCount, "order")} not yet paid` });
  if (settings.feature_instagram && summary.unreadMessages > 0)
    strips.push({ url: "/admin/instagram", tone: "sky", icon: ChatBubbleLeftRightIcon, title: `${summary.unreadMessages} unread ${plural(summary.unreadMessages, "message")}`, text: "Instagram & Facebook DMs waiting for a reply" });

  return (
    <div className="w-full pb-24">
      <h1 className="mb-8 text-2xl font-bold tracking-tight text-gray-950 sm:text-3xl">Dashboard</h1>

      {/* ── Greeting ── */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-gray-900">{greeting}, {admin.name}</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            Here&apos;s how <span className="font-medium text-gray-700">{settings.store_name}</span> is doing today — {summary.ordersToday} {plural(summary.ordersToday, "order")}, {inr(summary.revenueToday)}.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a href="/" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50">
            <ArrowTopRightOnSquareIcon className="size-4" /> View website
          </a>
          <Link href="/admin/catalog/products/new" className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700">
            <PlusIcon className="size-4" /> Add product
          </Link>
        </div>
      </div>

      {/* ── Needs attention ── */}
      {strips.length > 0 && (
        <div className={cx("mb-6 grid grid-cols-1 gap-3", (strips.length === 2 || strips.length === 4) && "lg:grid-cols-2", (strips.length === 3 || strips.length >= 5) && "lg:grid-cols-3")}>
          {strips.map((s) => {
            const t = STRIP_TONES[s.tone];
            const IconCmp = s.icon;
            return (
              <Link key={s.title} href={s.url} className={cx("group flex items-center gap-3 rounded-2xl border px-4 py-3 transition", t.box)}>
                <span className={cx("flex size-9 shrink-0 items-center justify-center rounded-xl", t.badge)}>
                  <IconCmp className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx("block text-sm font-semibold", t.title)}>{s.title}</span>
                  <span className={cx("block text-xs", t.text)}>{s.text}</span>
                </span>
                <ArrowRightMini className={cx("size-4 shrink-0 transition group-hover:translate-x-0.5", t.arrow)} />
              </Link>
            );
          })}
        </div>
      )}

      {/* ── Stats ── */}
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatTile
          label="Needs action" icon={ClockIcon} color="amber" value={summary.action.toLocaleString("en-IN")}
          sub={summary.action > 0 ? "Review now →" : summary.awaitingCustomer > 0 ? `${summary.awaitingCustomer} waiting on customer proof` : "All caught up"}
          pulse={summary.action > 0} url="/admin/orders?tab=action"
        />
        <StatTile label="Orders today" icon={ShoppingBagIcon} color="sky" value={summary.ordersToday.toLocaleString("en-IN")} sub={`${summary.orders7d} in the last 7 days`} url="/admin/orders" />
        <StatTile
          label="Revenue this month" icon={BanknotesIcon} color="teal" value={inr(summary.revenueMonth)}
          sub={change === null ? (summary.avgOrderValue ? `Avg order ${inr(summary.avgOrderValue)}` : "All orders except cancelled") : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change)}% vs same days last month`}
        />
        <StatTile
          label="Customers" icon={UsersIcon} color="indigo" value={summary.customers.toLocaleString("en-IN")}
          sub={summary.newCustomersMonth > 0 ? `+${summary.newCustomersMonth} new this month` : "Everyone with an account"} url="/admin/customers"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        {/* ═════════ Main column ═════════ */}
        <div className="min-w-0 space-y-6">
          <SalesChart
            days={days}
            range={`${dayLabel.format(series[0].date)} – ${dayLabel.format(series[series.length - 1].date)}`}
            points={series.map((p) => ({ label: dayLabel.format(p.date), day: dayLong.format(p.date), orders: p.orders, revenue: p.revenue }))}
          />

          {/* Recent orders */}
          <section className={cx(CARD, "overflow-hidden")}>
            <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Recent orders</h3>
                <p className="text-xs text-gray-500">The latest orders from the website and app</p>
              </div>
              <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700">
                All orders <ArrowRightMini className="size-4" />
              </Link>
            </div>
            {recent.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <ShoppingBagIcon className="mx-auto size-7 text-gray-300" />
                <p className="mt-2 text-sm font-medium text-gray-700">No orders yet</p>
                <p className="text-xs text-gray-400">Orders appear here the moment a customer checks out.</p>
              </div>
            ) : (
              recent.map((o) => {
                const meta = ORDER_STATUS[o.status];
                return (
                  <Link key={o.id} href={`/admin/orders/${o.id}`} className="flex items-center gap-3 border-b border-black/5 px-5 py-3.5 transition-colors last:border-0 hover:bg-gray-50/80">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gray-100 to-gray-200 text-[11px] font-bold text-gray-600">{initials(o.customerName)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">{o.customerName}</p>
                      <p className="truncate text-xs text-gray-500">
                        {o.number} · {o._count.items} {plural(o._count.items, "item")} · {DELIVERY_LABEL[o.deliveryMethod]} · {paymentLabel(o.paymentMethod, o.paymentStatus)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm font-bold tabular-nums text-gray-900">{o.hasQuote && !Number(o.total) ? "Quote" : inr(Number(o.total))}</span>
                      <span className="flex items-center gap-2">
                        <span className="hidden whitespace-nowrap text-[11px] text-gray-400 sm:inline">{ago(o.createdAt)}</span>
                        <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", meta.pill)}>{meta.label}</span>
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </section>

          {/* Best sellers */}
          <section className={cx(CARD, "p-5")}>
            <div className="flex items-end justify-between">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Best sellers this month</h3>
                <p className="text-xs text-gray-500">Most ordered items, excluding cancelled orders</p>
              </div>
              <Link href="/admin/catalog/products" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700">
                Products <ArrowRightMini className="size-4" />
              </Link>
            </div>
            {top.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center">
                <TrophyIcon className="mx-auto size-6 text-gray-300" />
                <p className="mt-2 text-sm text-gray-500">Best sellers show up here once orders come in this month.</p>
              </div>
            ) : (
              <ol className="mt-4 space-y-3.5">
                {top.map((p, i) => (
                  <li key={p.name} className="flex items-center gap-3">
                    <span className={cx("flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold", i === 0 ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500")}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-sm font-semibold text-gray-900">{p.name}</p>
                        <p className="shrink-0 text-sm font-bold tabular-nums text-gray-900">{inr(p.revenue)}</p>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                          <div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.round((p.lines / topMax) * 100)}%` }} />
                        </div>
                        <span className="shrink-0 text-[11px] tabular-nums text-gray-500">{p.lines} {plural(p.lines, "order")}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* ═════════ Side column ═════════ */}
        <aside className="space-y-6">
          <WebsiteCard shopName={settings.store_name} siteUrl={siteUrl} products={summary.activeProducts} hours={settings.shop_hours} />

          {/* Order pipeline */}
          <section className={CARD}>
            <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
              <h3 className="text-sm font-semibold text-gray-900">Order pipeline</h3>
              <span className="text-xs text-gray-400">{totalOrders.toLocaleString("en-IN")} all time</span>
            </div>
            <div className="px-5 py-4">
              {totalOrders > 0 && (
                <div className="flex h-2 overflow-hidden rounded-full bg-gray-100">
                  {statuses.filter((s) => s.count > 0).map((s) => (
                    <div key={s.status} className={cx(ORDER_STATUS[s.status].dot, "h-full")} style={{ width: `${(s.count / totalOrders) * 100}%` }} title={`${ORDER_STATUS[s.status].label}: ${s.count}`} />
                  ))}
                </div>
              )}
              <ul className={cx(totalOrders > 0 && "mt-3", "space-y-0.5")}>
                {statuses.map((s) => (
                  <li key={s.status}>
                    <Link href={`/admin/orders?tab=${ORDER_STATUS[s.status].tab}`} className="-mx-2 flex items-center justify-between rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-gray-50">
                      <span className="flex items-center gap-2 text-gray-600"><span className={cx("size-2 rounded-full", ORDER_STATUS[s.status].dot)} />{ORDER_STATUS[s.status].label}</span>
                      <span className="font-semibold tabular-nums text-gray-900">{s.count.toLocaleString("en-IN")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Quote requests */}
          {settings.feature_quotes && (
            <section className={CARD}>
              <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
                <h3 className="text-sm font-semibold text-gray-900">Quote requests</h3>
                <Link href="/admin/quotes" className="text-xs font-semibold text-primary-600 hover:text-primary-700">Open</Link>
              </div>
              {totalQuotes === 0 ? (
                <div className="px-5 py-8 text-center">
                  <DocumentTextIcon className="mx-auto size-6 text-gray-300" />
                  <p className="mt-2 text-xs text-gray-500">Bulk and custom enquiries from the website and Instagram land here.</p>
                </div>
              ) : (
                <>
                  <div className="px-5 py-4">
                    <div className="flex h-2 overflow-hidden rounded-full bg-gray-100">
                      {quotes.filter((q) => q.count > 0).map((q) => (
                        <div key={q.status} className={cx(QUOTE_STATUS[q.status].dot, "h-full")} style={{ width: `${(q.count / totalQuotes) * 100}%` }} title={`${QUOTE_STATUS[q.status].label}: ${q.count}`} />
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                      {quotes.map((q) => (
                        <span key={q.status} className="flex items-center gap-1.5 text-xs text-gray-600">
                          <span className={cx("size-2 rounded-full", QUOTE_STATUS[q.status].dot)} />
                          {QUOTE_STATUS[q.status].label}
                          <span className="font-semibold tabular-nums text-gray-900">{q.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <ul className="divide-y divide-black/5 border-t border-black/6">
                    {latest.map((q) => (
                      <li key={q.id} className="px-5 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-gray-800">{q.name}</span>
                          <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", QUOTE_STATUS[q.status].pill)}>{QUOTE_STATUS[q.status].label}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-gray-500">
                          {q.product?.name ?? q.subject ?? q.category?.name ?? "Enquiry"}
                          {q.quantity && ` · ${q.quantity}`} · {ago(q.createdAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {/* Mobile app */}
          <section className={cx(CARD, "overflow-hidden")}>
            <div className="flex items-start gap-3 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white">
                <DevicePhoneMobileIcon className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-gray-900">Shop mobile app</h3>
                <p className="mt-0.5 text-xs text-gray-500">Get order alerts and update orders from your phone. Scan a QR code to sign in — no password needed.</p>
              </div>
            </div>
            <div className="px-5 pb-5">
              <Link href="/admin/settings/mobile-app" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50">
                <QrCodeIcon className="size-4" /> Show QR code
              </Link>
              <Link href="/admin/settings/mobile-app" className="mt-2 block text-center text-xs font-semibold text-gray-500 hover:text-gray-700">Phones signed in &amp; alerts</Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
