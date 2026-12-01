import * as z from "zod";
import { publicOrigin } from "@/modules/ai/oauth";
import { markOrderPaid } from "@/modules/orders/service";
import { appRoute, body, refreshAdmin } from "@/modules/mobile/api";
import { findOrder, loadOrder } from "@/modules/mobile/orders";

export const POST = appRoute<{ id: string }>("orders.edit", async ({ admin, request }, { id }) => {
  const order = await findOrder(id);
  const data = await body(request, z.object({ reference: z.string().trim().max(120).optional() }));
  if (order.paymentStatus !== "paid") {
    await markOrderPaid(order.id, data.reference || null, admin.name);
    refreshAdmin(order.id);
  }
  return { data: await loadOrder(id, publicOrigin(request.headers)) };
});
