import { db } from "@/lib/db";
import { ApiError, appRoute, intParam } from "@/modules/mobile/api";
import { customer, orderRow } from "@/modules/mobile/present";

/** One customer with their saved addresses and latest 20 orders. */
export const GET = appRoute<{ id: string }>("customers.view", async (_ctx, { id }) => {
  const row = await db.customer.findUnique({
    where: { id: intParam(id) },
    include: {
      addresses: { orderBy: [{ isDefault: "desc" }, { id: "asc" }] },
      orders: { include: { _count: { select: { items: true } } }, orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!row) throw new ApiError(404, "Customer not found.");

  const [count, spent] = await Promise.all([
    db.order.count({ where: { customerId: row.id } }),
    db.order.aggregate({ where: { customerId: row.id, status: { not: "cancelled" } }, _sum: { total: true } }),
  ]);
  return {
    data: customer({ ...row, ordersCount: count, totalSpent: Number(spent._sum.total ?? 0) }),
    addresses: row.addresses.map((a) => [a.name, a.line, a.city, a.state].filter(Boolean).join(", ") + ` - ${a.pincode}`),
    orders: row.orders.map(orderRow),
  };
});
