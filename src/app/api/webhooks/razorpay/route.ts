import { db } from "@/lib/db";
import { verifyWebhookSignature } from "@/modules/payments/razorpay";
import { markRazorpayPaid } from "@/modules/orders/service";

/**
 * Razorpay webhook (payment.captured / order.paid). Set this URL and a secret
 * (RAZORPAY_WEBHOOK_SECRET) in the Razorpay dashboard.
 */
export async function POST(request: Request) {
  const body = await request.text();
  if (!verifyWebhookSignature(body, request.headers.get("x-razorpay-signature") ?? "")) {
    return new Response("Invalid signature", { status: 400 });
  }

  let event: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const payment = event.payload?.payment?.entity;
  if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.order_id && payment.id) {
    const order = await db.order.findFirst({ where: { razorpayOrderId: payment.order_id }, select: { id: true } });
    if (order) await markRazorpayPaid(order.id, payment.id);
  }

  return new Response("ok");
}
