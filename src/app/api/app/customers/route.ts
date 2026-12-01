import { db } from "@/lib/db";
import { like } from "@/lib/search";
import type { Prisma } from "@/generated/prisma/client";
import { appRoute, meta, paging } from "@/modules/mobile/api";
import { customer } from "@/modules/mobile/present";

const PER_PAGE = 30;

/** Orders count and total spent (cancelled orders don't count) for these customers. */
async function totals(ids: number[]) {
  const [counts, sums] = await Promise.all([
    db.order.groupBy({ by: ["customerId"], where: { customerId: { in: ids } }, _count: true }),
    db.order.groupBy({ by: ["customerId"], where: { customerId: { in: ids }, status: { not: "cancelled" } }, _sum: { total: true } }),
  ]);
  const count = new Map(counts.map((r) => [r.customerId, r._count]));
  const sum = new Map(sums.map((r) => [r.customerId, Number(r._sum.total ?? 0)]));
  return (id: number) => ({ ordersCount: count.get(id) ?? 0, totalSpent: sum.get(id) ?? 0 });
}

/** Filters (all optional): search, type (business|gst|repeat|no_orders), sort (recent|top_spent|most_orders|name). */
export const GET = appRoute("customers.view", async ({ request }) => {
  const url = new URL(request.url);
  const search = url.searchParams.get("search")?.trim();
  const type = url.searchParams.get("type");
  const sort = url.searchParams.get("sort");

  const and: Prisma.CustomerWhereInput[] = [];
  if (search) and.push({ OR: [{ name: like(search) }, { phone: like(search) }, { company: like(search) }] });
  if (type === "business") and.push({ company: { not: null } }, { NOT: { company: "" } });
  if (type === "gst") and.push({ gstin: { not: null } }, { NOT: { gstin: "" } });
  if (type === "no_orders") and.push({ orders: { none: {} } });
  const where: Prisma.CustomerWhereInput = { AND: and };

  const { page, skip, take } = paging(url, PER_PAGE);

  // "repeat" and "top spent" need order totals, so rank every matching id first (fine for one shop's customers).
  if (type === "repeat" || sort === "top_spent") {
    const all = await db.customer.findMany({ where, select: { id: true, createdAt: true } });
    const t = await totals(all.map((c) => c.id));
    let ranked = all.map((c) => ({ ...c, ...t(c.id) }));
    if (type === "repeat") ranked = ranked.filter((c) => c.ordersCount >= 2);
    ranked.sort((a, b) =>
      sort === "top_spent" ? b.totalSpent - a.totalSpent || b.createdAt.getTime() - a.createdAt.getTime()
      : sort === "most_orders" ? b.ordersCount - a.ordersCount || b.createdAt.getTime() - a.createdAt.getTime()
      : b.createdAt.getTime() - a.createdAt.getTime(),
    );
    const slice = ranked.slice(skip, skip + take);
    const rows = await db.customer.findMany({ where: { id: { in: slice.map((c) => c.id) } } });
    const byId = new Map(rows.map((r) => [r.id, r]));
    return {
      data: slice.map((c) => customer({ ...byId.get(c.id)!, ordersCount: c.ordersCount, totalSpent: c.totalSpent })),
      meta: meta(page, PER_PAGE, ranked.length),
    };
  }

  const orderBy: Prisma.CustomerOrderByWithRelationInput[] =
    sort === "most_orders" ? [{ orders: { _count: "desc" } }, { createdAt: "desc" }] : sort === "name" ? [{ name: "asc" }] : [{ createdAt: "desc" }];
  const [rows, total] = await Promise.all([db.customer.findMany({ where, orderBy, skip, take }), db.customer.count({ where })]);
  const t = await totals(rows.map((r) => r.id));
  return { data: rows.map((r) => customer({ ...r, ...t(r.id) })), meta: meta(page, PER_PAGE, total) };
});
