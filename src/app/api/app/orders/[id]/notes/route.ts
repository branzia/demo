import * as z from "zod";
import { db } from "@/lib/db";
import { publicOrigin } from "@/modules/ai/oauth";
import { appRoute, body, refreshAdmin } from "@/modules/mobile/api";
import { findOrder, loadOrder } from "@/modules/mobile/orders";

export const POST = appRoute<{ id: string }>("orders.edit", async ({ request }, { id }) => {
  const order = await findOrder(id);
  const data = await body(request, z.object({ admin_notes: z.string().trim().max(3000).nullish() }));
  await db.order.update({ where: { id: order.id }, data: { adminNotes: data.admin_notes || null } });
  refreshAdmin(order.id);
  return { data: await loadOrder(id, publicOrigin(request.headers)) };
});
