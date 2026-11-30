import { after } from "next/server";
import { appSecret, verifyToken, isSource } from "@/modules/social/meta-api";
import { handleMetaWebhook, validSignature } from "@/modules/social/webhook";
import { handleWhatsAppWebhook } from "@/modules/whatsapp/webhook";

/**
 * Meta webhooks: {APP_URL}/api/webhooks/meta/instagram | facebook | whatsapp.
 * GET answers Meta's verification with META_WEBHOOK_VERIFY_TOKEN; POST checks the signature.
 */
const SOURCES = ["instagram", "facebook", "whatsapp"];

export async function GET(request: Request, { params }: RouteContext<"/api/webhooks/meta/[source]">) {
  const { source } = await params;
  const q = new URL(request.url).searchParams;
  const token = verifyToken();
  if (SOURCES.includes(source) && token && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === token) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request, { params }: RouteContext<"/api/webhooks/meta/[source]">) {
  const { source } = await params;
  const raw = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  if (source === "whatsapp") {
    const ok = await handleWhatsAppWebhook(raw, signature);
    return new Response(ok ? "" : "Invalid signature", { status: ok ? 200 : 401 });
  }
  if (!isSource(source)) return new Response("", { status: 404 });
  // Answer Meta fast; storing and automations happen after the response.
  if (!validSignature(raw, signature, appSecret(source))) {
    console.warn(`[meta] ${source} webhook signature invalid`);
    return new Response("Invalid signature", { status: 401 });
  }
  after(() => handleMetaWebhook(source, raw, signature).catch((e) => console.error("[meta] webhook failed:", e)));
  return new Response("", { status: 200 });
}
