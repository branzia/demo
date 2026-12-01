import * as z from "zod";
import { db } from "@/lib/db";
import { appRoute, body } from "@/modules/mobile/api";

/** Register the phone's Firebase push token so order alerts reach it. */
export const POST = appRoute(null, async ({ admin, request }) => {
  const data = await body(request, z.object({ token: z.string().min(1).max(500), platform: z.enum(["android", "ios"]).optional() }));
  await db.deviceToken.upsert({
    where: { adminId_token: { adminId: admin.id, token: data.token } },
    create: { adminId: admin.id, token: data.token, platform: data.platform ?? null },
    update: { platform: data.platform ?? null },
  });
  return { ok: true };
});

export const DELETE = appRoute(null, async ({ admin, request }) => {
  const data = await body(request, z.object({ token: z.string().max(500).optional() }));
  if (data.token) await db.deviceToken.deleteMany({ where: { adminId: admin.id, token: data.token } });
  return { ok: true };
});
