"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { DOCUMENT_TYPES, isFile, saveUpload, UploadError } from "@/lib/storage";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import type { OrderStatus } from "@/generated/prisma/enums";
import { markOrderPaid, setOrderStatus } from "./service";
import { nextStatus, ORDER_STATUS } from "./status";

/** Admin order actions (order page header + bulk status on the list). All need orders.edit. */

const STATUSES = Object.keys(ORDER_STATUS) as [OrderStatus, ...OrderStatus[]];
const note = (form: FormData) => String(form.get("note") ?? "").trim().slice(0, 500) || null;

function refresh(id?: number) {
  revalidatePath("/admin", "layout");
  if (id) revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/account", "layout");
}

export async function advanceOrder(id: number): Promise<FormState> {
  const admin = await requireAdmin("orders.edit");
  const order = await db.order.findUnique({ where: { id } });
  if (!order) return { error: "Order not found." };
  const next = nextStatus(order.status, order.deliveryMethod);
  if (!next) return { error: "This order has no next step." };
  await setOrderStatus(order.id, next, null, admin.name);
  refresh(id);
  return { ok: `Marked as ${ORDER_STATUS[next].label}` };
}

export async function changeOrderStatus(id: number, _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("orders.edit");
  const status = z.enum(STATUSES).safeParse(form.get("status"));
  if (!status.success) return { errors: { status: ["Choose a status"] } };
  const order = await db.order.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!order) return { error: "Order not found." };
  if (order.status === status.data && note(form)) {
    await db.orderStatusHistory.create({ data: { orderId: id, status: status.data, note: note(form), by: admin.name } });
  } else {
    await setOrderStatus(id, status.data, note(form), admin.name);
  }
  refresh(id);
  return { ok: "Status updated" };
}

export async function bulkOrderStatus(_s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("orders.edit");
  const status = z.enum(STATUSES).safeParse(form.get("status"));
  if (!status.success) return { errors: { status: ["Choose a status"] } };
  const ids = form.getAll("ids").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) return { error: "Select at least one order." };
  for (const id of ids.slice(0, 200)) await setOrderStatus(id, status.data, note(form), admin.name);
  refresh();
  return { ok: `${ids.length} ${ids.length === 1 ? "order" : "orders"} updated` };
}

/** Save a proof (kept in private storage) and move the order to Proof sent. */
export async function uploadProof(id: number, _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("orders.edit");
  const order = await db.order.findUnique({ where: { id } });
  if (!order) return { error: "Order not found." };
  const file = form.get("file");
  if (!isFile(file)) return { errors: { file: ["Choose the proof image or PDF"] } };

  const types = Object.fromEntries(Object.entries(DOCUMENT_TYPES).filter(([t]) => t !== "image/svg+xml"));
  let filePath: string;
  try {
    filePath = await saveUpload(file, `private/proofs/${order.number}`, { types, maxMb: 20 });
  } catch (e) {
    if (e instanceof UploadError) return { errors: { file: [e.message] } };
    throw e;
  }
  const message = note(form);
  await db.orderProof.create({ data: { orderId: id, filePath, note: message, status: "pending", uploadedBy: admin.name } });

  const historyNote = `Proof uploaded${message ? `: ${message}` : ""}`.slice(0, 500);
  if (order.status === "proof_sent") {
    await db.orderStatusHistory.create({ data: { orderId: id, status: "proof_sent", note: historyNote, by: admin.name } });
  } else if (order.status !== "cancelled" && order.status !== "delivered") {
    await setOrderStatus(id, "proof_sent", historyNote, admin.name);
  }
  // The "proof ready" email to the customer is sent from Phase 7.
  refresh(id);
  return { ok: "Proof sent to the customer’s account" };
}

export async function recordPayment(id: number, _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("orders.edit");
  const order = await db.order.findUnique({ where: { id }, select: { paymentStatus: true, status: true } });
  if (!order) return { error: "Order not found." };
  if (order.paymentStatus === "paid") return { error: "This order is already paid." };
  const reference = String(form.get("reference") ?? "").trim().slice(0, 191) || null;
  await markOrderPaid(id, reference, admin.name);
  refresh(id);
  return { ok: "Payment recorded" };
}

export async function saveOrderNotes(id: number, _s: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("orders.edit");
  const adminNotes = String(form.get("adminNotes") ?? "").trim().slice(0, 5000) || null;
  const updated = await db.order.updateMany({ where: { id }, data: { adminNotes } });
  if (!updated.count) return { error: "Order not found." };
  refresh(id);
  return { ok: "Notes saved" };
}
