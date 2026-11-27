import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import type { Settings } from "@/modules/settings/defaults";

/**
 * Razorpay Standard Checkout with the shop's own keys (.env).
 * The owner only switches it on or off under Settings → Payments.
 * Flow: create a Razorpay order → Checkout.js on the pay page → verify the
 * signature on return. The webhook (payment.captured / order.paid) is the
 * safety net if the customer closes the tab before returning.
 */
const API = "https://api.razorpay.com/v1";

export class RazorpayError extends Error {}

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function razorpayEnabled(s: Pick<Settings, "pay_razorpay">): boolean {
  return razorpayConfigured() && Boolean(s.pay_razorpay);
}

export function razorpayKeyId(): string {
  return process.env.RAZORPAY_KEY_ID ?? "";
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The Razorpay order for one of our orders, created once and re-used on retries. */
export async function createRazorpayOrder(order: { id: number; number: string; total: unknown; phone: string; razorpayOrderId: string | null }): Promise<string> {
  if (order.razorpayOrderId) return order.razorpayOrderId;

  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  let res: Response;
  try {
    res = await fetch(`${API}/orders`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Math.round(Number(order.total) * 100),
        currency: "INR",
        receipt: order.number,
        notes: { order_number: order.number, phone: order.phone },
      }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (e) {
    console.error("Razorpay order create failed", e);
    throw new RazorpayError("network");
  }
  if (!res.ok) {
    console.error("Razorpay order create failed", res.status, await res.text().catch(() => ""));
    throw new RazorpayError(String(res.status));
  }
  const id = String(((await res.json()) as { id?: string }).id ?? "");
  if (!id) throw new RazorpayError("no id");
  await db.order.update({ where: { id: order.id }, data: { razorpayOrderId: id } });
  return id;
}

/** Checkout.js handler signature: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
export function verifyPaymentSignature(razorpayOrderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(`${razorpayOrderId}|${paymentId}`).digest("hex");
  return safeEqual(expected, signature);
}

/** Webhook signature: HMAC-SHA256 of the raw body with the webhook secret. */
export function verifyWebhookSignature(body: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  return safeEqual(createHmac("sha256", secret).update(body).digest("hex"), signature);
}
