import "server-only";
import { db } from "@/lib/db";
import { ApiError, intParam } from "./api";
import { order, orderInclude } from "./present";

/** The order for an /api/app/orders/[id] route, or a 404. */
export async function findOrder(id: string) {
  const row = await db.order.findUnique({ where: { id: intParam(id) } });
  if (!row) throw new ApiError(404, "Order not found.");
  return row;
}

/** The full order as the app shows it. */
export async function loadOrder(id: string, origin: string) {
  const row = await db.order.findUnique({ where: { id: intParam(id) }, include: orderInclude });
  if (!row) throw new ApiError(404, "Order not found.");
  return order(row, origin);
}
