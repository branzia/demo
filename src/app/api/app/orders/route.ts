import { db } from "@/lib/db";
import { like } from "@/lib/search";
import type { Prisma } from "@/generated/prisma/client";
import { DeliveryMethod, OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { shopDate, shopParts, startOfShopDay } from "@/modules/insights/shop-insights";
import { appRoute, meta, paging } from "@/modules/mobile/api";
import { orderRow } from "@/modules/mobile/present";

const PER_PAGE = 20;
const isIn = <T extends string>(values: Record<string, T>, v: string | null): v is T => !!v && Object.values(values).includes(v as T);

/**
 * Filters (all optional): status (open|<status>), search, payment (cod_pending|paid|unpaid),
 * method (<payment method>), delivery (pickup|local|courier), period (today|week|month),
 * sort (newest|oldest|amount_high|amount_low). meta.counts = per-status counts for the other filters.
 */
export const GET = appRoute("orders.view", async ({ request }) => {
  const url = new URL(request.url);
  const q = (k: string) => url.searchParams.get(k);
  const and: Prisma.OrderWhereInput[] = [];

  const payment = q("payment");
  if (payment === "cod_pending") and.push({ paymentMethod: "cod", paymentStatus: "pending", status: { not: "cancelled" } });
  if (payment === "paid") and.push({ paymentStatus: "paid" });
  if (payment === "unpaid") and.push({ paymentStatus: { not: "paid" }, status: { not: "cancelled" } });
  const method = q("method");
  if (isIn(PaymentMethod, method)) and.push({ paymentMethod: method });
  const delivery = q("delivery");
  if (isIn(DeliveryMethod, delivery)) and.push({ deliveryMethod: delivery });
  const now = new Date();
  const { y, m } = shopParts(now);
  if (q("period") === "today") and.push({ createdAt: { gte: startOfShopDay(now) } });
  if (q("period") === "week") and.push({ createdAt: { gte: new Date(startOfShopDay(now).getTime() - 6 * 86_400_000) } });
  if (q("period") === "month") and.push({ createdAt: { gte: shopDate(y, m, 1) } });
  const search = q("search")?.trim();
  if (search) and.push({ OR: [{ number: like(search) }, { customerName: like(search) }, { phone: like(search) }] });

  const filtered: Prisma.OrderWhereInput = { AND: and };
  const status = q("status");
  const where: Prisma.OrderWhereInput =
    status === "open"
      ? { AND: [...and, { status: { notIn: ["delivered", "cancelled"] } }] }
      : isIn(OrderStatus, status)
        ? { AND: [...and, { status }] }
        : filtered;

  const sort = q("sort");
  const orderBy: Prisma.OrderOrderByWithRelationInput[] =
    sort === "oldest"
      ? [{ createdAt: "asc" }]
      : sort === "amount_high"
        ? [{ total: "desc" }, { createdAt: "desc" }]
        : sort === "amount_low"
          ? [{ total: "asc" }, { createdAt: "desc" }]
          : [{ createdAt: "desc" }];

  const { page, skip, take } = paging(url, PER_PAGE);
  const [rows, total, byStatus] = await Promise.all([
    db.order.findMany({ where, include: { _count: { select: { items: true } } }, orderBy, skip, take }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], where: filtered, _count: true }),
  ]);

  const counts: Record<string, number> = Object.fromEntries(byStatus.map((r) => [r.status, r._count]));
  counts.all = byStatus.reduce((s, r) => s + r._count, 0);
  counts.open = byStatus.filter((r) => r.status !== "delivered" && r.status !== "cancelled").reduce((s, r) => s + r._count, 0);

  return { data: rows.map(orderRow), meta: { ...meta(page, PER_PAGE, total), counts } };
});
