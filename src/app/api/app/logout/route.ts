import * as z from "zod";
import { db } from "@/lib/db";
import { appRoute, body } from "@/modules/mobile/api";

/** Sign this phone out: its token stops working and, when sent, its push token is removed. */
export const POST = appRoute(null, async ({ admin, token, request }) => {
  const data = await body(request, z.object({ push_token: z.string().max(500).optional() }));
  if (data.push_token) await db.deviceToken.deleteMany({ where: { adminId: admin.id, token: data.push_token } });
  await db.apiToken.deleteMany({ where: { id: token.id } });
  return { ok: true };
});
