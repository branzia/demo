import { handleCourierWebhook } from "@/modules/shipping/service";

/**
 * Tracking updates pushed by the courier gateway: {APP_URL}/api/webhooks/courier.
 * Shiprocket sends the token from SHIPROCKET_WEBHOOK_TOKEN in the x-api-key header.
 */
export async function POST(request: Request) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const trusted = await handleCourierWebhook(request.headers, body);
  return Response.json({ ok: trusted }, { status: trusted ? 200 : 401 });
}
