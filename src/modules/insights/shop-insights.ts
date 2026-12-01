import "server-only";
import { db } from "@/lib/db";
import type { OrderStatus, QuoteStatus } from "@/generated/prisma/enums";
import { NEEDS_ACTION, ORDER_STATUS, QUOTE_STATUS } from "@/modules/orders/status";

/**
 * Every figure on the admin dashboard. Days are counted in the shop's time zone
 * (IST by default); cancelled orders never count as sales.
 */
const TZ_OFFSET_MIN = 330; // Asia/Kolkata

/** Start of the shop-local day containing `d`, as a UTC Date. */
export function startOfShopDay(d: Date): Date {
  const local = new Date(d.getTime() + TZ_OFFSET_MIN * 60_000);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - TZ_OFFSET_MIN * 60_000);
}
function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86_400_000);
}
/** Shop-local calendar fields for a UTC date. */
export function shopParts(d: Date) {
  const local = new Date(d.getTime() + TZ_OFFSET_MIN * 60_000);
  return { y: local.getUTCFullYear(), m: local.getUTCMonth(), day: local.getUTCDate(), hour: local.getUTCHours() };
}
export function shopDate(y: number, m: number, day: number) {
  return new Date(Date.UTC(y, m, day) - TZ_OFFSET_MIN * 60_000);
}

const live = { status: { not: "cancelled" as OrderStatus } };
const money = (v: unknown) => Number(v ?? 0);

export async function dashboardSummary() {
  const now = new Date();
  const today = startOfShopDay(now);
  const { y, m, day, hour } = shopParts(now);
  const monthStart = shopDate(y, m, 1);
  const lastMonthStart = shopDate(y, m - 1, 1);
  const lastMonthSameDay = shopDate(y, m - 1, Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate()) + 1);

  const [todayAgg, weekCount, monthAgg, lastMonthAgg, action, awaiting, changes, newQuotes, cod, unread, customers, newCustomers, activeProducts] =
    await Promise.all([
      db.order.aggregate({ where: { ...live, createdAt: { gte: today } }, _count: true, _sum: { total: true } }),
      db.order.count({ where: { ...live, createdAt: { gte: addDays(today, -6) } } }),
      db.order.aggregate({ where: { ...live, createdAt: { gte: monthStart } }, _count: true, _sum: { total: true } }),
      db.order.aggregate({ where: { ...live, createdAt: { gte: lastMonthStart, lt: lastMonthSameDay } }, _sum: { total: true } }),
      db.order.aggregate({ where: { status: { in: NEEDS_ACTION } }, _count: true, _sum: { total: true } }),
      db.order.count({ where: { status: "proof_sent" } }),
      db.order.count({ where: { status: "proof_sent", proofs: { some: { status: "changes_requested" } } } }),
      db.quoteRequest.count({ where: { status: "new" } }),
      db.order.aggregate({ where: { ...live, paymentMethod: "cod", paymentStatus: { not: "paid" } }, _count: true, _sum: { total: true } }),
      db.socialContact.aggregate({ _sum: { unreadCount: true } }),
      db.customer.count(),
      db.customer.count({ where: { createdAt: { gte: monthStart } } }),
      db.product.count({ where: { isAvailable: true } }),
    ]);

  const revenueMonth = money(monthAgg._sum.total);
  const lastMonth = money(lastMonthAgg._sum.total);

  return {
    hour,
    ordersToday: todayAgg._count,
    revenueToday: money(todayAgg._sum.total),
    orders7d: weekCount,
    revenueMonth,
    revenueChange: lastMonth > 0 ? Math.round(((revenueMonth - lastMonth) / lastMonth) * 100) : null,
    avgOrderValue: monthAgg._count ? revenueMonth / monthAgg._count : 0,
    action: action._count,
    actionValue: money(action._sum.total),
    awaitingCustomer: awaiting,
    changesRequested: changes,
    newQuotes,
    codDue: money(cod._sum.total),
    codDueCount: cod._count,
    unreadMessages: unread._sum.unreadCount ?? 0,
    customers,
    newCustomersMonth: newCustomers,
    activeProducts,
  };
}

/** Order counts per status, in pipeline order. Proof statuses only when proof approval is on. */
export async function statusCounts(withProofs: boolean) {
  const rows = await db.order.groupBy({ by: ["status"], _count: true });
  const byStatus = new Map(rows.map((r) => [r.status, r._count]));
  return (Object.keys(ORDER_STATUS) as OrderStatus[])
    .filter((s) => withProofs || !ORDER_STATUS[s].proofOnly || byStatus.get(s))
    .map((status) => ({ status, count: byStatus.get(status) ?? 0 }));
}

export async function quoteCounts() {
  const rows = await db.quoteRequest.groupBy({ by: ["status"], _count: true });
  const byStatus = new Map(rows.map((r) => [r.status, r._count]));
  return (Object.keys(QUOTE_STATUS) as QuoteStatus[]).map((status) => ({ status, count: byStatus.get(status) ?? 0 }));
}

/** Orders and revenue per shop-local day for the last `days` days (oldest first). */
export async function dailySeries(days: number) {
  const start = addDays(startOfShopDay(new Date()), -(days - 1));
  const orders = await db.order.findMany({ where: { ...live, createdAt: { gte: start } }, select: { createdAt: true, total: true } });
  const buckets = Array.from({ length: days }, (_, i) => ({ date: addDays(start, i), orders: 0, revenue: 0 }));
  for (const o of orders) {
    const i = Math.floor((startOfShopDay(o.createdAt).getTime() - start.getTime()) / 86_400_000);
    if (buckets[i]) {
      buckets[i].orders++;
      buckets[i].revenue += money(o.total);
    }
  }
  return buckets;
}

export function recentOrders(limit = 8) {
  return db.order.findMany({ orderBy: { createdAt: "desc" }, take: limit, include: { _count: { select: { items: true } } } });
}

/** Most ordered items this month (by number of order lines), excluding cancelled orders. */
export async function topProducts(limit = 5) {
  const { y, m } = shopParts(new Date());
  const rows = await db.orderItem.groupBy({
    by: ["name"],
    where: { order: { ...live, createdAt: { gte: shopDate(y, m, 1) } } },
    _count: { _all: true },
    _sum: { price: true },
    orderBy: { _count: { name: "desc" } },
    take: limit,
  });
  return rows.map((r) => ({ name: r.name, lines: r._count._all, revenue: money(r._sum.price) }));
}

export function latestQuotes(limit = 3) {
  return db.quoteRequest.findMany({ orderBy: { createdAt: "desc" }, take: limit, include: { product: { select: { name: true } }, category: { select: { name: true } } } });
}
