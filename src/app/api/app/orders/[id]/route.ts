import { publicOrigin } from "@/modules/ai/oauth";
import { appRoute } from "@/modules/mobile/api";
import { loadOrder } from "@/modules/mobile/orders";

export const GET = appRoute<{ id: string }>("orders.view", async ({ request }, { id }) => ({ data: await loadOrder(id, publicOrigin(request.headers)) }));
