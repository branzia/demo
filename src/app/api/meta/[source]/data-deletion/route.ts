import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { isSource } from "@/modules/social/meta-api";
import { parseSignedRequest } from "@/modules/social/webhook";
import { appUrl } from "@/modules/notifications/mail-layout";

/**
 * A person asks Meta to delete what this app holds about them:
 * {APP_URL}/api/meta/{instagram|facebook}/data-deletion
 */
export async function POST(request: Request, { params }: RouteContext<"/api/meta/[source]/data-deletion">) {
  const { source } = await params;
  if (!isSource(source)) return Response.json({ error: "Unknown source" }, { status: 404 });
  const form = await request.formData().catch(() => null);
  const data = parseSignedRequest(source, String(form?.get("signed_request") ?? ""));
  if (!data) return Response.json({ error: "Invalid signed_request" }, { status: 400 });

  const userId = String(data.user_id ?? "");
  if (userId) {
    const contacts = await db.socialContact.findMany({ where: { providerUserId: userId }, select: { id: true } });
    const ids = contacts.map((c) => c.id);
    if (ids.length) {
      await db.socialComment.deleteMany({ where: { contactId: { in: ids } } });
      await db.socialContact.deleteMany({ where: { id: { in: ids } } }); // messages cascade
    }
  }
  const code = createHash("sha256").update(`${userId}|${process.env.AUTH_SECRET ?? ""}`).digest("hex").slice(0, 16);
  return Response.json({ url: `${appUrl()}/data-deletion?code=${code}`, confirmation_code: code });
}
