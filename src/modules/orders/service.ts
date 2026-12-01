import "server-only";
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { DOCUMENT_TYPES, saveUpload } from "@/lib/storage";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { ResolvedLine } from "@/modules/cart/service";
import { formatInr } from "@/modules/catalog/pricing";
import { emit } from "@/modules/notifications/events";

/** A line sold out (or has fewer left) between viewing the cart and placing the order. Nothing was saved. */
export class StockError extends Error {
  constructor(public itemName: string) {
    super(`Not enough stock for ${itemName}`);
  }
}

type Tx = Prisma.TransactionClient;

/** e.g. ORD2611270427: ORD + yymmdd + 4 random digits. */
async function newOrderNumber(tx: Tx): Promise<string> {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "2-digit", month: "2-digit", day: "2-digit" }).format(new Date()).replace(/-/g, "");
  for (;;) {
    const n = `ORD${ymd}${randomInt(1000, 10000)}`;
    if (!(await tx.order.findUnique({ where: { number: n }, select: { id: true } }))) return n;
  }
}

/**
 * Take stock for the lines (the same variant on several lines counted together).
 * Each decrement only succeeds while enough is left, so two customers buying
 * the last one at once can't both get it.
 */
async function takeStock(tx: Tx, lines: { variantId: number; qty: number; name: string }[]) {
  const wanted = new Map<number, { qty: number; name: string }>();
  for (const l of lines) {
    const w = wanted.get(l.variantId);
    wanted.set(l.variantId, { qty: (w?.qty ?? 0) + l.qty, name: l.name });
  }
  for (const [id, { qty, name }] of wanted) {
    const taken = await tx.productVariant.updateMany({ where: { id, stockQty: { not: null, gte: qty } }, data: { stockQty: { decrement: qty } } });
    if (taken.count === 0 && (await tx.productVariant.count({ where: { id, stockQty: { not: null } } }))) throw new StockError(name);
  }
}

/** Put a cancelled order's stock back. Only variants that track stock are touched. */
async function restoreStock(tx: Tx, orderId: number) {
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { variantId: true, quantity: true } });
  for (const i of items) {
    if (i.variantId) await tx.productVariant.updateMany({ where: { id: i.variantId, stockQty: { not: null } }, data: { stockQty: { increment: i.quantity } } });
  }
}

export type NewOrder = Omit<Prisma.OrderUncheckedCreateInput, "number" | "status" | "items" | "history">;

/**
 * Create the order, its items and the first history row in one transaction,
 * taking tracked stock first. Throws StockError when a line ran out meanwhile.
 * `data` runs inside the same transaction, after stock is taken (e.g. to create the customer).
 */
export async function placeOrder(data: (tx: Tx) => Promise<NewOrder>, lines: ResolvedLine[]) {
  const order = await db.$transaction(async (tx) => {
    await takeStock(
      tx,
      lines.map((l) => ({ variantId: l.variantId, qty: l.qty, name: l.name })),
    );
    const order = await tx.order.create({
      data: {
        ...(await data(tx)),
        number: await newOrderNumber(tx),
        status: "placed",
        items: {
          create: lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            name: l.name,
            sku: l.sku,
            summary: l.summary.slice(0, 1000) || null,
            notes: l.notes,
            quantity: l.qty,
            unitPrice: l.unitPrice,
            price: l.lineTotal === null ? null : Math.round((l.lineTotal - l.comboDiscount) * 100) / 100,
            gstRate: l.gstRate,
            hsnCode: l.hsnCode,
            config: {
              variantId: l.variantId,
              qty: l.qty,
              answers: l.line.answers,
              design: l.line.design ?? null,
              designFiles: l.line.designFiles ?? [],
              comboWith: l.line.comboWith ?? null,
              comboDiscount: l.comboDiscount,
              designFee: l.designFee,
            },
            files: l.files.length ? l.files : undefined,
          })),
        },
        history: { create: { status: "placed", by: "Customer" } },
      },
    });
    return order;
  });
  await emit({ type: "order.placed", orderId: order.id });
  return order;
}

/** Move an order to a status, putting stock back when it is cancelled, and tell the customer. */
export async function setOrderStatus(orderId: number, status: OrderStatus, note?: string | null, by = "Shop") {
  if (status === "cancelled") {
    // A cancelled order must not leave a courier pickup booked.
    const current = await db.order.findUnique({ where: { id: orderId }, select: { status: true, courierAwb: true } });
    if (current?.courierAwb && current.status !== "cancelled") {
      const { cancelCourierForCancelledOrder } = await import("@/modules/shipping/service");
      await cancelCourierForCancelledOrder(orderId, by);
    }
  }
  let changed = false;
  const result = await db.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status === status) return order;
    changed = true;
    if (status === "cancelled") await restoreStock(tx, order.id);
    // Delivered COD order = cash collected.
    const codCollected = status === "delivered" && order.paymentMethod === "cod" && order.paymentStatus !== "paid";
    const updated = await tx.order.update({
      where: { id: order.id },
      data: { status, ...(codCollected && { paymentStatus: "paid", paidAt: new Date() }) },
    });
    await tx.orderStatusHistory.create({ data: { orderId: order.id, status, note: note?.slice(0, 500) ?? null, by } });
    return updated;
  });
  if (changed) await emit({ type: "order.status", orderId, status, by });
  return result;
}

export async function markOrderPaid(orderId: number, reference?: string | null, by = "Shop") {
  const result = await db.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const updated = await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: "paid", paymentReference: reference || order.paymentReference, paidAt: new Date() },
    });
    await tx.orderStatusHistory.create({
      data: { orderId: order.id, status: order.status, note: `${order.paymentMethod === "cod" ? "COD collected" : "Payment received"}${reference ? ` (${reference})` : ""}`.slice(0, 500), by },
    });
    return updated;
  });
  await emit({ type: "order.paid", orderId });
  return result;
}

const PROOF_TYPES = Object.fromEntries(Object.entries(DOCUMENT_TYPES).filter(([t]) => t !== "image/svg+xml"));

/**
 * Save a proof (kept in private storage) and move the order to Proof sent.
 * Used by the admin order page and the mobile app. Throws UploadError for a bad file.
 */
export async function addOrderProof(order: { id: number; number: string; status: OrderStatus }, file: File, note: string | null, by: string) {
  const filePath = await saveUpload(file, `private/proofs/${order.number}`, { types: PROOF_TYPES, maxMb: 20 });
  await db.orderProof.create({ data: { orderId: order.id, filePath, note, status: "pending", uploadedBy: by } });

  const historyNote = `Proof uploaded${note ? `: ${note}` : ""}`.slice(0, 500);
  if (order.status === "proof_sent") {
    await db.orderStatusHistory.create({ data: { orderId: order.id, status: "proof_sent", note: historyNote, by } });
  } else if (order.status !== "cancelled" && order.status !== "delivered") {
    await setOrderStatus(order.id, "proof_sent", historyNote, by);
  }
}

/** Razorpay said this order is paid (return page or webhook). Safe to call twice. */
export async function markRazorpayPaid(orderId: number, paymentId: string) {
  // Only the first caller flips pending → paid.
  const flipped = await db.order.updateMany({ where: { id: orderId, paymentStatus: { not: "paid" } }, data: { paymentStatus: "paid", paymentReference: paymentId, paidAt: new Date() } });
  if (!flipped.count) return;
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  await db.orderStatusHistory.create({ data: { orderId, status: order.status, note: `Payment received (${paymentId})`.slice(0, 500), by: "Razorpay" } });
  // Paid after the unpaid order was auto-cancelled (customer kept the payment page open).
  if (order.status === "cancelled") {
    await db.orderStatusHistory.create({
      data: { orderId, status: order.status, note: `Payment of ${formatInr(order.total)} arrived after this order was cancelled. Re-open it or refund the customer.`, by: "System" },
    });
    await emit({ type: "order.paid_after_cancel", orderId });
  }
  await emit({ type: "order.paid", orderId });
}

/** Is this unpaid online-payment order past the payment window? */
export function paymentWindowOver(order: { paymentMethod: string; paymentStatus: string; status: string; total: unknown; createdAt: Date }, minutes: number): boolean {
  return (
    order.paymentMethod === "razorpay" &&
    order.paymentStatus === "pending" &&
    order.status === "placed" &&
    Number(order.total) > 0 &&
    minutes > 0 &&
    order.createdAt.getTime() < Date.now() - minutes * 60_000
  );
}

/**
 * Cancel online-payment orders still unpaid after `minutes` and put their stock
 * back, so an abandoned payment doesn't hold stock. Run by the worker every 10 minutes.
 */
export async function cancelUnpaidOnlineOrders(minutes: number): Promise<number> {
  const orders = await db.order.findMany({
    where: { paymentMethod: "razorpay", paymentStatus: "pending", status: "placed", total: { gt: 0 }, createdAt: { lt: new Date(Date.now() - minutes * 60_000) } },
    select: { id: true },
  });
  for (const o of orders) await setOrderStatus(o.id, "cancelled", `Online payment not completed within ${minutes} minutes`, "System");
  return orders.length;
}
