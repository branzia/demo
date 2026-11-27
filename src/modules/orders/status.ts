import type { DeliveryMethod, OrderStatus, PaymentMethod, PaymentStatus, QuoteStatus } from "@/generated/prisma/enums";

/** Order statuses in pipeline order, with label and colours (dot = pipeline bar, pill = badge). */
export const ORDER_STATUS: Record<OrderStatus, { label: string; dot: string; pill: string; tab: string; proofOnly?: boolean }> = {
  placed: { label: "Order placed", dot: "bg-amber-500", pill: "bg-amber-50 text-amber-700", tab: "action" },
  proof_sent: { label: "Proof sent", dot: "bg-sky-500", pill: "bg-sky-50 text-sky-700", tab: "proof", proofOnly: true },
  proof_approved: { label: "Proof approved", dot: "bg-primary-500", pill: "bg-primary-50 text-primary-700", tab: "action", proofOnly: true },
  confirmed: { label: "Confirmed", dot: "bg-teal-500", pill: "bg-teal-50 text-teal-700", tab: "action" },
  processing: { label: "Processing", dot: "bg-violet-500", pill: "bg-violet-50 text-violet-700", tab: "processing" },
  ready: { label: "Ready for pickup", dot: "bg-indigo-500", pill: "bg-indigo-50 text-indigo-700", tab: "dispatch" },
  shipped: { label: "Out for delivery", dot: "bg-indigo-400", pill: "bg-indigo-50 text-indigo-700", tab: "dispatch" },
  delivered: { label: "Delivered", dot: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-700", tab: "done" },
  cancelled: { label: "Cancelled", dot: "bg-rose-400", pill: "bg-rose-50 text-rose-700", tab: "cancelled" },
};

/**
 * The one-click "Mark as …" step from the order page. Proofs are optional per order,
 * so a new order goes straight to Confirmed; "Upload proof" moves it to Proof sent instead.
 */
export function nextStatus(status: OrderStatus, delivery: DeliveryMethod): OrderStatus | null {
  switch (status) {
    case "placed":
    case "proof_approved":
      return "confirmed";
    case "proof_sent":
      return "proof_approved";
    case "confirmed":
      return "processing";
    case "processing":
      return delivery === "pickup" ? "ready" : "shipped";
    case "ready":
    case "shipped":
      return "delivered";
    default:
      return null;
  }
}

/** Statuses where the shop has to do something next. */
export const NEEDS_ACTION: OrderStatus[] = ["placed", "proof_approved", "confirmed"];

export const QUOTE_STATUS: Record<QuoteStatus, { label: string; dot: string; pill: string }> = {
  new: { label: "New", dot: "bg-rose-500", pill: "bg-rose-50 text-rose-700" },
  contacted: { label: "Contacted", dot: "bg-amber-500", pill: "bg-amber-50 text-amber-700" },
  quoted: { label: "Quoted", dot: "bg-sky-500", pill: "bg-sky-50 text-sky-700" },
  won: { label: "Won", dot: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-700" },
  lost: { label: "Lost", dot: "bg-gray-400", pill: "bg-gray-100 text-gray-600" },
};

export const DELIVERY_LABEL: Record<DeliveryMethod, string> = { pickup: "Store pickup", local: "Local delivery", courier: "Courier" };

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  razorpay: "Online (Razorpay)",
  cod: "Cash on Delivery",
  upi: "UPI",
  bank: "Bank transfer",
  shop: "Pay at shop",
};

/** Short payment state shown in order rows: "COD to collect", "Paid", "Pending"… */
export function paymentLabel(method: PaymentMethod, status: PaymentStatus): string {
  if (method === "cod") return status === "paid" ? "COD collected" : "COD to collect";
  return { pending: "Pending", paid: "Paid", failed: "Payment failed", refunded: "Refunded" }[status];
}
