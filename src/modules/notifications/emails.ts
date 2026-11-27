import "server-only";
import { db } from "@/lib/db";
import { sendMail, type Mail } from "@/lib/mail";
import { getSettings } from "@/modules/settings/service";
import type { Settings } from "@/modules/settings/defaults";
import type { OrderStatus } from "@/generated/prisma/enums";
import { formatInr } from "@/modules/catalog/pricing";
import { DELIVERY_LABEL, PAYMENT_LABEL, paymentLabel } from "@/modules/orders/status";
import { addressLine, fmtDate, itemsLine } from "@/modules/customers/orders";
import { renderInvoice } from "@/modules/invoices/invoice-pdf";
import {
  orderPlacedMail,
  orderUpdateMail,
  passwordResetMail,
  paymentReceivedMail,
  quoteReceivedMail,
  shopAlertMail,
  welcomeMail,
  type MailOrder,
  type Rendered,
  type ShopAlert,
} from "./mail-templates";

/**
 * Every email the shop sends. Each one can be switched off in Admin → Settings → Emails
 * (the password reset is always on). A failed send is logged and never breaks the order,
 * payment or sign-up that triggered it.
 */

/** Statuses the customer hears about by email ("Placed" has its own confirmation). */
const CUSTOMER_STATUSES: OrderStatus[] = ["proof_sent", "proof_approved", "confirmed", "processing", "ready", "shipped", "delivered", "cancelled"];

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Where shop alerts go: "Send shop emails to" (several allowed), else the shop's contact email. */
export function shopAddresses(s: Settings): string[] {
  return String(s.email_shop_to || s.email || "")
    .split(/[,;\s]+/)
    .map((a) => a.trim())
    .filter(isEmail);
}

async function send(s: Settings, to: string | string[] | null | undefined, mail: Rendered, extra: Partial<Mail> = {}): Promise<boolean> {
  const list = [to ?? []].flat().filter(isEmail);
  if (!list.length) return false;
  return sendMail({
    to: list,
    fromName: s.store_name,
    // Customers who press reply reach the shop's own inbox.
    replyTo: s.email && isEmail(s.email) ? { name: s.store_name, address: s.email } : undefined,
    ...mail,
    ...extra,
  });
}

const sendToShop = (s: Settings, alert: ShopAlert, replyTo?: string | null) => {
  const to = shopAddresses(s);
  return to.length ? send(s, to, shopAlertMail(s, alert), { replyTo: replyTo && isEmail(replyTo) ? replyTo : undefined }) : Promise.resolve(false);
};

async function loadOrder(orderId: number) {
  return db.order.findUnique({
    where: { id: orderId },
    include: { items: { orderBy: { id: "asc" } }, customer: { select: { email: true } } },
  });
}

type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;
const customerAddress = (o: LoadedOrder) => o.email || o.customer?.email || null;
const adminOrderUrl = (o: { id: number }) => `/admin/orders/${o.id}`;
const inr = (n: unknown) => formatInr(n as number);

export async function orderPlacedEmails(orderId: number): Promise<void> {
  const [o, s] = await Promise.all([loadOrder(orderId), getSettings()]);
  if (!o) return;

  if (s.email_order_placed) {
    let attachments: Mail["attachments"];
    if (!o.hasQuote) {
      try {
        attachments = [{ filename: `invoice-${o.number}.pdf`, content: await renderInvoice(o.id), contentType: "application/pdf" }];
      } catch (e) {
        console.error("[mail] invoice PDF failed:", e);
      }
    }
    await send(s, customerAddress(o), orderPlacedMail(s, o as MailOrder, { proofs: s.feature_proofs, invoiceAttached: Boolean(attachments) }), { attachments });
  }

  if (s.email_shop_new_order) {
    await sendToShop(
      s,
      {
        heading: `New order ${o.number} · ${inr(o.total)}${o.hasQuote ? " + quote" : ""}`,
        intro: `${o.customerName} placed an order on the website.`,
        details: {
          Order: o.number,
          Customer: o.customerName + (o.company ? ` (${o.company})` : ""),
          Phone: o.phone,
          Email: o.email,
          Items: itemsLine(o.items),
          Total: inr(o.total) + (o.hasQuote ? " + quote items" : ""),
          Payment: PAYMENT_LABEL[o.paymentMethod],
          Delivery: DELIVERY_LABEL[o.deliveryMethod],
          Address: addressLine(o.address),
        },
        buttonUrl: adminOrderUrl(o),
        buttonLabel: "Open order",
      },
      customerAddress(o),
    );
  }
}

/**
 * After a status change. Only the steps a customer cares about send anything,
 * and never what the customer just did themselves on the website.
 */
export async function orderStatusEmails(orderId: number, status: OrderStatus, by: string): Promise<void> {
  const [o, s] = await Promise.all([loadOrder(orderId), getSettings()]);
  if (!o) return;
  const order = { ...o, status } as MailOrder;
  const selfInflicted = by === "Customer" && (status === "proof_approved" || status === "cancelled");

  if (CUSTOMER_STATUSES.includes(status) && !selfInflicted && s.email_order_updates) {
    const proofNote = status === "proof_sent" ? (await db.orderProof.findFirst({ where: { orderId }, orderBy: { id: "desc" }, select: { note: true } }))?.note : null;
    // Staff history notes are internal; the only extra line is why an order was cancelled automatically.
    const note = status === "cancelled" && by === "System" ? "The online payment was not completed in time, so the order was cancelled automatically." : null;
    await send(s, customerAddress(o), orderUpdateMail(s, order, { note, proofNote }));
  }

  if (status === "cancelled" && by === "Customer" && s.email_shop_cancelled) {
    await sendToShop(s, {
      heading: `Order ${o.number} cancelled by the customer`,
      intro: `${o.customerName} cancelled their order on the website. Any stock it held has been put back.`,
      details: { Order: o.number, Customer: o.customerName, Phone: o.phone, Total: inr(o.total), Payment: paymentLabel(o.paymentMethod, o.paymentStatus) },
      buttonUrl: adminOrderUrl(o),
      buttonLabel: "Open order",
    });
  }
}

export async function paymentReceivedEmail(orderId: number): Promise<void> {
  const [o, s] = await Promise.all([loadOrder(orderId), getSettings()]);
  if (!o || !s.email_payment_received || o.paymentStatus !== "paid") return;
  await send(s, customerAddress(o), paymentReceivedMail(s, o as MailOrder));
}

export async function proofReplyEmail(orderId: number, approved: boolean, comment: string | null): Promise<void> {
  const [o, s] = await Promise.all([loadOrder(orderId), getSettings()]);
  if (!o || !s.email_shop_proof_reply) return;
  await sendToShop(
    s,
    {
      heading: `${approved ? "Proof approved" : "Changes requested"} · ${o.number}`,
      intro: approved ? `${o.customerName} approved the proof. The order is ready to go ahead.` : `${o.customerName} asked for changes to the proof.`,
      details: { Order: o.number, Customer: o.customerName, Phone: o.phone, Comment: comment },
      buttonUrl: adminOrderUrl(o),
      buttonLabel: "Open order",
    },
    customerAddress(o),
  );
}

export async function quoteEmails(quoteId: number): Promise<void> {
  const [q, s] = await Promise.all([db.quoteRequest.findUnique({ where: { id: quoteId } }), getSettings()]);
  if (!q) return;
  if (s.email_quote_received && q.email) await send(s, q.email, quoteReceivedMail(s, q));
  if (s.email_shop_new_quote) {
    await sendToShop(
      s,
      {
        heading: `New quote request · ${q.subject || "Custom request"}`,
        intro: `${q.name} asked for a price on the website. Call or WhatsApp them with a quote.`,
        details: { Name: q.name, Phone: q.phone, Email: q.email, Needs: q.subject || "Custom request", Quantity: q.quantity, "Needed by": q.neededBy ? fmtDate(q.neededBy) : null, Details: q.details },
        buttonUrl: "/admin/quotes",
        buttonLabel: "Open quote requests",
      },
      q.email,
    );
  }
}

export async function welcomeEmail(customerId: number): Promise<void> {
  const [c, s] = await Promise.all([db.customer.findUnique({ where: { id: customerId }, select: { name: true, email: true } }), getSettings()]);
  if (!c?.email || !s.email_welcome) return;
  await send(s, c.email, welcomeMail(s, { name: c.name, email: c.email }));
}

/** Always sent (it isn't one of the switchable emails). */
export async function passwordResetEmail(to: string, opts: Parameters<typeof passwordResetMail>[1]): Promise<boolean> {
  const s = await getSettings();
  return send(s, to, passwordResetMail(s, opts));
}

/** "Send test email" in Settings → Emails. Ignores the switches. */
export async function sendTestEmail(to: string): Promise<boolean> {
  const s = await getSettings();
  return send(
    s,
    to,
    shopAlertMail(s, {
      heading: `Test email · ${s.store_name}`,
      intro: "Emails from your website are working. Order, quote and payment emails will arrive like this one.",
      buttonUrl: "/",
      buttonLabel: "Visit the website",
    }),
  );
}
