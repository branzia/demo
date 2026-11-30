import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import type { OrderStatus } from "@/generated/prisma/enums";
import { formatInr } from "@/modules/catalog/pricing";
import { PAYMENT_LABEL } from "@/modules/orders/status";
import { orderPlacedEmails, orderStatusEmails, paymentReceivedEmail, proofReplyEmail, quoteEmails, welcomeEmail } from "./emails";
import { notifyStaff } from "./staff";
import { enqueue } from "./queue";

/**
 * Things that happened in the shop, and who hears about them (emails to the customer and
 * the shop, the bell in the admin panel, phone alerts). The website calls emit(); the work
 * runs in the worker when Redis is set up, otherwise right after the response is sent.
 * Only ids travel with an event: the latest data is read when it is handled.
 */
export type ShopEvent =
  | { type: "order.placed"; orderId: number }
  | { type: "order.status"; orderId: number; status: OrderStatus; by: string }
  | { type: "order.paid"; orderId: number }
  | { type: "order.paid_after_cancel"; orderId: number }
  | { type: "proof.reply"; orderId: number; approved: boolean; comment: string | null }
  | { type: "quote.new"; quoteId: number }
  | { type: "customer.welcome"; customerId: number }
  | { type: "social.comment"; commentId: number }
  | { type: "social.message"; messageId: number; payload: string | null };

export const EVENT_JOB = "event";

export async function emit(event: ShopEvent): Promise<void> {
  if (await enqueue(EVENT_JOB, event)) return;
  const run = () => handleEvent(event);
  try {
    after(run); // inside a request: send after the page has been answered
  } catch {
    await run(); // outside a request (worker, scripts)
  }
}

const orderAlert = (o: { id: number }) => ({ url: `/admin/orders/${o.id}`, data: { type: "order", id: String(o.id), url: `/orders/${o.id}` } });

/** Run one event. Each step is separate, so a failed email doesn't stop the phone alert. */
export async function handleEvent(e: ShopEvent): Promise<void> {
  const steps: (() => Promise<unknown>)[] = [];
  const s = await getSettings();

  switch (e.type) {
    case "order.placed": {
      steps.push(() => orderPlacedEmails(e.orderId));
      if (s.notify_new_order)
        steps.push(async () => {
          const o = await db.order.findUnique({ where: { id: e.orderId }, select: { id: true, number: true, customerName: true, total: true, hasQuote: true, paymentMethod: true } });
          if (!o) return;
          await notifyStaff({
            permission: "orders.view",
            title: `New order ${o.number}`,
            body: `${o.customerName} · ${formatInr(o.total as never)}${o.hasQuote ? " + quote" : ""} · ${PAYMENT_LABEL[o.paymentMethod]}`,
            icon: "order",
            ...orderAlert(o),
          });
        });
      break;
    }
    case "order.status": {
      steps.push(() => orderStatusEmails(e.orderId, e.status, e.by));
      if (e.status === "cancelled" && e.by === "Customer")
        steps.push(async () => {
          const o = await db.order.findUnique({ where: { id: e.orderId }, select: { id: true, number: true, customerName: true, total: true } });
          if (!o) return;
          await notifyStaff({
            permission: "orders.view",
            title: `Order ${o.number} cancelled`,
            body: `${o.customerName} cancelled the order (${formatInr(o.total as never)}). Stock was put back.`,
            icon: "warning",
            push: s.notify_new_order,
            ...orderAlert(o),
          });
        });
      break;
    }
    case "order.paid":
      steps.push(() => paymentReceivedEmail(e.orderId));
      break;
    case "order.paid_after_cancel":
      steps.push(async () => {
        const o = await db.order.findUnique({ where: { id: e.orderId }, select: { id: true, number: true, total: true } });
        if (!o) return;
        await notifyStaff({
          permission: "orders.view",
          title: `Payment for cancelled order ${o.number}`,
          body: `${formatInr(o.total as never)} arrived after the order was cancelled. Re-open it or refund the customer.`,
          icon: "warning",
          ...orderAlert(o),
        });
      });
      break;
    case "proof.reply":
      steps.push(() => proofReplyEmail(e.orderId, e.approved, e.comment));
      steps.push(async () => {
        const o = await db.order.findUnique({ where: { id: e.orderId }, select: { id: true, number: true, customerName: true } });
        if (!o) return;
        await notifyStaff({
          permission: "orders.view",
          title: `${e.approved ? "Proof approved" : "Changes requested"} · ${o.number}`,
          body: o.customerName + (e.comment ? `: ${e.comment}` : ""),
          icon: "proof",
          ...orderAlert(o),
        });
      });
      break;
    case "quote.new":
      steps.push(() => quoteEmails(e.quoteId));
      if (s.notify_new_quote)
        steps.push(async () => {
          const q = await db.quoteRequest.findUnique({ where: { id: e.quoteId }, select: { id: true, name: true, subject: true, quantity: true } });
          if (!q) return;
          await notifyStaff({
            permission: "quotes.view",
            title: "New quote request",
            body: [q.name, q.subject || "Custom request", q.quantity].filter(Boolean).join(" · "),
            icon: "quote",
            url: "/admin/quotes",
            data: { type: "quote", id: String(q.id), url: `/quotes/${q.id}` },
          });
        });
      break;
    case "customer.welcome":
      steps.push(() => welcomeEmail(e.customerId));
      break;
    case "social.comment":
      steps.push(async () => (await import("@/modules/social/engine")).handleComment(e.commentId));
      break;
    case "social.message":
      steps.push(async () => (await import("@/modules/social/engine")).handleMessage(e.messageId, e.payload));
      break;
  }

  const results = await Promise.allSettled(steps.map((step) => step()));
  for (const r of results) if (r.status === "rejected") console.error(`[events] ${e.type} step failed:`, r.reason);
}
