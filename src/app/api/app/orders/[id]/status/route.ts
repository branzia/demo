import * as z from "zod";
import { OrderStatus } from "@/generated/prisma/enums";
import { publicOrigin } from "@/modules/ai/oauth";
import { setOrderStatus } from "@/modules/orders/service";
import { appRoute, body, refreshAdmin } from "@/modules/mobile/api";
import { findOrder, loadOrder } from "@/modules/mobile/orders";

export const POST = appRoute<{ id: string }>("orders.edit", async ({ admin, request }, { id }) => {
  const order = await findOrder(id);
  const data = await body(request, z.object({ status: z.enum(OrderStatus, "Choose a status."), note: z.string().trim().max(500).optional() }));
  await setOrderStatus(order.id, data.status, data.note || null, admin.name);
  refreshAdmin(order.id);
  return { data: await loadOrder(id, publicOrigin(request.headers)) };
});
