import { db } from "@/lib/db";
import { isSource } from "@/modules/social/meta-api";
import { parseSignedRequest } from "@/modules/social/webhook";

/** Meta's deauthorize callback: {APP_URL}/api/meta/{instagram|facebook}/deauthorize */
export async function POST(request: Request, { params }: RouteContext<"/api/meta/[source]/deauthorize">) {
  const { source } = await params;
  if (!isSource(source)) return new Response("", { status: 404 });
  const form = await request.formData().catch(() => null);
  if (!parseSignedRequest(source, String(form?.get("signed_request") ?? ""))) return new Response("Invalid signed_request", { status: 400 });
  await db.socialChannel.updateMany({ where: { source }, data: { status: "disconnected", accessToken: null, tokenExpiresAt: null } });
  return new Response("", { status: 200 });
}
