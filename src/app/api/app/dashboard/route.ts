import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { formatInr } from "@/modules/catalog/pricing";
import { shopDate, shopParts, startOfShopDay } from "@/modules/insights/shop-insights";
import { NEEDS_ACTION } from "@/modules/orders/status";
import { can } from "@/modules/team/access";
import { appRoute } from "@/modules/mobile/api";
import { allStatuses, orderRow } from "@/modules/mobile/present";

/** Only the parts the admin may see: order figures need orders.view, quote counts quotes.view. */
export const GET = appRoute(null, async ({ admin }) => {
  const out: Record<string, unknown> = {};

  if (can(admin, "orders.view")) {
    const now = new Date();
    const { y, m } = shopParts(now);
    const live = { status: { not: "cancelled" } } satisfies Prisma.OrderWhereInput;
    const period = (from: Date) => db.order.aggregate({ where: { ...live, createdAt: { gte: from } }, _count: true, _sum: { total: true } });
    const [today, month, needsAction, awaitingProof, cod, byStatus, recent] = await Promise.all([
      period(startOfShopDay(now)),
      period(shopDate(y, m, 1)),
      db.order.count({ where: { status: { in: NEEDS_ACTION } } }),
      db.order.count({ where: { status: "proof_sent" } }),
      db.order.aggregate({ where: { ...live, paymentMethod: "cod", paymentStatus: "pending" }, _sum: { total: true } }),
      db.order.groupBy({ by: ["status"], _count: true }),
      db.order.findMany({ include: { _count: { select: { items: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    ]);
    const counts = new Map<OrderStatus, number>(byStatus.map((r) => [r.status, r._count]));
    Object.assign(out, {
      today: { orders: today._count, revenue: formatInr(today._sum.total ?? 0) },
      month: { orders: month._count, revenue: formatInr(month._sum.total ?? 0) },
      needs_action: needsAction,
      awaiting_proof_approval: awaitingProof,
      cod_to_collect: formatInr(cod._sum.total ?? 0),
      status_counts: allStatuses().map((s) => ({ ...s, count: counts.get(s.value) ?? 0 })),
      recent_orders: recent.map(orderRow),
    });
  }
  if (can(admin, "quotes.view")) out.new_quotes = await db.quoteRequest.count({ where: { status: "new" } });

  return out;
});
