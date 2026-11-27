import type { DeliveryMethod, OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import { ORDER_STATUS } from "@/modules/orders/status";

/** Customer-side order rules, shared by the account pages and their Server Actions. */

const PIPELINE = Object.keys(ORDER_STATUS) as OrderStatus[];

type OrderLike = { status: OrderStatus; deliveryMethod: DeliveryMethod; paymentMethod: PaymentMethod; paymentStatus: PaymentStatus };

/**
 * The steps shown in the order tracker. Proof steps only appear for orders
 * that actually went through a proof; the last-but-one step depends on delivery.
 */
export function orderFlow(order: Pick<OrderLike, "status" | "deliveryMethod">, hasProof: boolean): OrderStatus[] {
  const proof = hasProof || order.status === "proof_sent" || order.status === "proof_approved";
  return [
    "placed",
    ...(proof ? (["proof_sent", "proof_approved"] as const) : []),
    "confirmed",
    "processing",
    order.deliveryMethod === "pickup" ? "ready" : "shipped",
    "delivered",
  ];
}

/** Index of the current step: the last step at or before the order's status in the pipeline. */
export function flowIndex(flow: OrderStatus[], status: OrderStatus): number {
  const at = PIPELINE.indexOf(status);
  let cur = -1;
  flow.forEach((s, i) => {
    if (PIPELINE.indexOf(s) <= at) cur = i;
  });
  return cur;
}

export const isOpen = (status: OrderStatus) => status !== "delivered" && status !== "cancelled";

/** Customers can cancel until the shop confirms the order. Paid orders need the shop (refund). */
export const canCancel = (o: Pick<OrderLike, "status" | "paymentStatus">) => o.status === "placed" && o.paymentStatus !== "paid";

/** Cash on delivery the customer still has to pay. */
export const codDue = (o: OrderLike) => o.paymentMethod === "cod" && o.paymentStatus === "pending" && isOpen(o.status);

/** Badge colour class (.sb-*) for a status. */
export const STATUS_BADGE: Record<OrderStatus, string> = {
  placed: "gray",
  proof_sent: "info",
  proof_approved: "primary",
  confirmed: "primary",
  processing: "warning",
  ready: "info",
  shipped: "info",
  delivered: "success",
  cancelled: "danger",
};

export function paymentBadge(status: PaymentStatus): string {
  return { paid: "success", refunded: "gray", failed: "danger", pending: "warning" }[status];
}

/** Message key for the short payment state, e.g. "COD to collect". */
export function paymentStateKey(method: PaymentMethod, status: PaymentStatus) {
  if (method === "cod" && status !== "refunded") return status === "paid" ? ("pay_state_cod_collected" as const) : ("pay_state_cod_to_collect" as const);
  return `pay_state_${status}` as const;
}

/** "Sneakers, Water bottle" */
export const itemsLine = (items: { name: string }[]) => items.map((i) => i.name).join(", ");

/** First word of a name, for greetings. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** "AS" for "Asha Sharma". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

type AddressJson = { line?: string; city?: string | null; state?: string | null; pincode?: string } | null;

export function addressLine(address: unknown): string | null {
  const a = address as AddressJson;
  if (!a?.line) return null;
  const city = a.city && !a.line.toLowerCase().includes(a.city.toLowerCase()) ? a.city : null;
  return [a.line, city, a.state, a.pincode].filter(Boolean).join(", ");
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const shortFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** 27 Nov 2026 */
export const fmtDate = (d: Date) => dateFmt.format(d);
/** 27 Nov 2026, 4:05 pm */
export const fmtDateTime = (d: Date) => dateTimeFmt.format(d);
/** 27 Nov, 4:05 pm */
export const fmtShort = (d: Date) => shortFmt.format(d);
