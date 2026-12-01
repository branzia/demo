import * as z from "zod";
import { db } from "@/lib/db";
import { publicOrigin } from "@/modules/ai/oauth";
import { appRoute, body } from "@/modules/mobile/api";
import { normalisePhone, userPayload } from "@/modules/mobile/user";

export const GET = appRoute(null, async ({ admin, request }) => ({ user: await userPayload(admin, publicOrigin(request.headers)) }));

/** Name and phone only: email and password stay on the web admin. */
export const PATCH = appRoute(null, async ({ admin, request }) => {
  const data = await body(
    request,
    z.object({
      name: z.string().trim().min(1, "Enter your name.").max(100),
      phone: z.preprocess(normalisePhone, z.string().regex(/^\d{10}$/, "Enter a 10-digit mobile number.").nullable()),
    }),
  );
  const updated = await db.admin.update({ where: { id: admin.id }, data: { name: data.name, phone: data.phone }, include: { role: true } });
  return { user: await userPayload(updated, publicOrigin(request.headers)) };
});
