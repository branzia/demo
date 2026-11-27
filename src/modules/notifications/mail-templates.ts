import "server-only";
import { esc } from "@/lib/mail";
import type { Settings } from "@/modules/settings/defaults";
import type { DeliveryMethod, OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import { formatInr } from "@/modules/catalog/pricing";
import { DELIVERY_LABEL, PAYMENT_LABEL } from "@/modules/orders/status";
import { addressLine, firstName, fmtDate, fmtDateTime } from "@/modules/customers/orders";
import { absUrl, button, details, h1, html, layout, mailTheme, note, orderItems, p, plain, small, type OrderForMail } from "./mail-layout";

/** Every email the shop sends, as subject + HTML + plain text. Data is loaded by ./emails.ts. */

export type Rendered = { subject: string; html: string; text: string };

const inr = (n: unknown) => formatInr(n as number);

export type MailOrder = OrderForMail & {
  id: number;
  number: string;
  customerId: number | null;
  customerName: string;
  company: string | null;
  phone: string;
  email: string | null;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string | null;
  paidAt: Date | null;
  address: unknown;
  courierName: string | null;
  courierAwb: string | null;
  courierTrackingUrl: string | null;
  createdAt: Date;
};

const orderUrl = (o: MailOrder) => (o.customerId ? absUrl(`/account/orders/${encodeURIComponent(o.number)}`) : null);
const isPaid = (o: MailOrder) => o.paymentStatus === "paid";

// ─── To customers ───

export function orderPlacedMail(s: Settings, o: MailOrder, opts: { proofs: boolean; invoiceAttached: boolean }): Rendered {
  const t = mailTheme(s);
  const name = firstName(o.customerName);
  const next = opts.proofs ? "Before we start, we'll send you a proof to check and approve." : "We'll let you know as soon as it's confirmed and on its way.";
  const delivery = DELIVERY_LABEL[o.deliveryMethod];
  const rows = {
    "Order number": o.number,
    "Placed on": fmtDateTime(o.createdAt),
    Delivery: delivery,
    Address: o.deliveryMethod === "pickup" ? null : addressLine(o.address),
    Payment: PAYMENT_LABEL[o.paymentMethod],
  };

  let howToPay = "";
  let howToPayText = "";
  if (!isPaid(o) && Number(o.total) > 0) {
    switch (o.paymentMethod) {
      case "upi":
        howToPayText = `Paying by UPI: once we confirm your order, pay to UPI ID ${s.upi_id} and send us the screenshot on WhatsApp.`;
        howToPay = `<strong>Paying by UPI:</strong> once we confirm your order, pay to UPI ID <strong>${esc(s.upi_id)}</strong> and send us the screenshot on WhatsApp.`;
        break;
      case "bank":
        howToPayText = `Paying by bank transfer: ${s.bank_account_name}, A/c ${s.bank_account_no}, IFSC ${s.bank_ifsc}, ${s.bank_name}. Please send us the transfer reference on WhatsApp.`;
        howToPay = `<strong>Paying by bank transfer:</strong> ${esc(s.bank_account_name)}, A/c ${esc(s.bank_account_no)}, IFSC ${esc(s.bank_ifsc)}, ${esc(s.bank_name)}. Please send us the transfer reference on WhatsApp.`;
        break;
      case "cod":
        howToPayText = `Cash on delivery: pay ${inr(o.total)} in cash or UPI to our delivery person when your order arrives.`;
        howToPay = `<strong>Cash on delivery:</strong> pay ${esc(inr(o.total))} in cash or UPI to our delivery person when your order arrives.`;
        break;
      case "shop":
        howToPayText = "Pay at the shop: pay when you collect your order.";
        howToPay = "<strong>Pay at the shop:</strong> pay when you collect your order.";
        break;
      case "razorpay":
        howToPayText = "Online payment pending: if your payment didn't go through, you can finish it from your order page.";
        howToPay = "<strong>Online payment pending:</strong> if your payment didn't go through, you can finish it from your order page.";
        break;
    }
  }

  const url = orderUrl(o);
  const content = [
    h1(t, `Thank you, ${name}!`).replace("0 0 10px", "0 0 6px"),
    p(`We've received your order <strong>${esc(o.number)}</strong>. ${esc(next)}`),
    orderItems(t, o, delivery, inr),
    details(t, rows),
    howToPay && note(t, howToPay, "warm"),
    o.hasQuote ? p("Some items need a custom price. We'll call or WhatsApp you with the quote before we start.") : "",
    url ? button(t, url, "View your order") : "",
    opts.invoiceAttached ? small(t, "Your invoice is attached as a PDF.") : "",
  ].join("");

  return {
    subject: `Order ${o.number} received · ${s.store_name}`,
    html: layout(s, t, { preheader: `We've got your order ${o.number}. ${next}`, content }),
    text: plain(s, [
      `Thank you, ${name}!`,
      `We've received your order ${o.number}. ${next}`,
      "",
      ...o.items.map((i) => `- ${i.name}${i.quantity > 1 ? ` × ${i.quantity}` : ""}: ${i.price === null ? "Quote" : inr(i.price)}`),
      `Total: ${inr(o.total)}${o.hasQuote ? " + quote items" : ""}`,
      "",
      ...Object.entries(rows).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
      howToPayText && `\n${howToPayText}`,
      url && `\nView your order: ${url}`,
    ]),
  };
}

/** Heading and message for each status the customer hears about. */
function statusCopy(s: Settings, o: MailOrder): [string, string] {
  switch (o.status) {
    case "proof_sent":
      return ["Your proof is ready", "Please take a look and tell us if it looks right. We start only after you approve it."];
    case "proof_approved":
      return ["Proof approved", "Thank you! Your order is now in the queue."];
    case "confirmed":
      return ["Your order is confirmed", "We've confirmed your order and will start getting it ready."];
    case "processing":
      return ["We're preparing your order", "Your order is being prepared right now. We'll let you know as soon as it's ready."];
    case "ready":
      return ["Ready for pickup", `Your order is ready. You can collect it from our shop${s.shop_hours ? ` (${s.shop_hours})` : ""}.`];
    case "shipped":
      return o.deliveryMethod === "local"
        ? ["Out for delivery", "Your order is out for delivery and will reach you soon."]
        : ["Your order is on its way", "Your order has left our shop and is on its way to you."];
    case "delivered":
      return ["Delivered. Thank you!", `Your order has been delivered. Thank you for shopping with ${s.store_name}. We hope you love it!`];
    case "cancelled":
      return ["Your order was cancelled", `Your order ${o.number} has been cancelled.`];
    default:
      return ["Order update", "There's an update on your order."];
  }
}

export function orderUpdateMail(s: Settings, o: MailOrder, opts: { note?: string | null; proofNote?: string | null }): Rendered {
  const t = mailTheme(s);
  const [heading, message] = statusCopy(s, o);
  const name = firstName(o.customerName);
  const url = orderUrl(o);
  const lead = `Hi ${name}, ${message.charAt(0).toLowerCase()}${message.slice(1)}`;
  const parts: string[] = [
    `<p style="margin:0 0 4px;font-size:13px;color:${t.muted};">Order ${esc(o.number)}</p>`,
    h1(t, heading),
    p(esc(lead)),
  ];
  const text: (string | null | false)[] = [`Order ${o.number}`, heading, "", lead];
  if (opts.note) {
    parts.push(p(esc(opts.note), "margin-top:12px;"));
    text.push(opts.note);
  }

  if (o.status === "proof_sent") {
    if (opts.proofNote) {
      parts.push(note(t, `<strong>Note from us:</strong> ${esc(opts.proofNote)}`));
      text.push(`Note from us: ${opts.proofNote}`);
    }
    if (url) {
      parts.push(button(t, url, "Approve or ask for changes"));
      text.push(`Approve or ask for changes: ${url}`);
    } else {
      parts.push(p("Reply on WhatsApp to approve it or tell us what to change.", "margin-top:14px;"));
      text.push("Reply on WhatsApp to approve it or tell us what to change.");
    }
  }

  if (o.status === "shipped") {
    const rows = { Courier: o.courierName, "Tracking number": o.courierAwb, "Delivering to": addressLine(o.address) };
    parts.push(details(t, rows));
    text.push(...Object.entries(rows).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`));
    if (o.courierTrackingUrl) {
      parts.push(button(t, o.courierTrackingUrl, "Track your parcel"));
      text.push(`Track your parcel: ${o.courierTrackingUrl}`);
    }
  }

  if (o.status === "ready") {
    parts.push(details(t, { "Pickup from": s.address }));
    text.push(`Pickup from: ${s.address}`);
    if (s.map_url) {
      parts.push(button(t, s.map_url, "Get directions"));
      text.push(`Directions: ${s.map_url}`);
    }
    if (!isPaid(o) && Number(o.total) > 0) {
      parts.push(p(`Amount to pay at pickup: <strong>${esc(inr(o.total))}</strong>`, "margin-top:14px;"));
      text.push(`Amount to pay at pickup: ${inr(o.total)}`);
    }
  }

  if (o.status === "cancelled" && isPaid(o)) {
    const refund = `You had already paid ${inr(o.total)}. We'll contact you about your refund.`;
    parts.push(p(esc(refund), "margin-top:14px;"));
    text.push(refund);
  }

  if (url && !["proof_sent", "shipped", "ready"].includes(o.status)) {
    const label = o.status === "delivered" ? "Order again" : "View your order";
    parts.push(button(t, url, label));
    text.push(`${label}: ${url}`);
  }

  return {
    subject: `${heading} · ${o.number}`,
    html: layout(s, t, { preheader: `${heading} · ${o.number}`, content: parts.join("") }),
    text: plain(s, text),
  };
}

export function paymentReceivedMail(s: Settings, o: MailOrder): Rendered {
  const t = mailTheme(s);
  const name = firstName(o.customerName);
  const rows = {
    Amount: inr(o.total),
    Order: o.number,
    "Paid by": PAYMENT_LABEL[o.paymentMethod],
    Reference: o.paymentReference,
    Date: o.paidAt ? fmtDateTime(o.paidAt) : null,
  };
  const invoice = o.customerId ? absUrl(`/account/orders/${encodeURIComponent(o.number)}/invoice`) : null;
  const content = [
    h1(t, "Payment received"),
    p(`Hi ${esc(name)}, thank you! We've received your payment for order <strong>${esc(o.number)}</strong>.`),
    details(t, rows),
    invoice ? button(t, invoice, "Download invoice") : "",
  ].join("");
  return {
    subject: `Payment received · ${o.number}`,
    html: layout(s, t, { preheader: `We received ${inr(o.total)} for order ${o.number}. Thank you!`, content }),
    text: plain(s, [
      "Payment received",
      `Hi ${name}, thank you! We've received your payment for order ${o.number}.`,
      "",
      ...Object.entries(rows).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
      invoice && `\nDownload invoice: ${invoice}`,
    ]),
  };
}

export type MailQuote = { name: string; phone: string | null; email: string | null; subject: string | null; quantity: string | null; neededBy: Date | null; details: string | null };

const quoteTitle = (q: MailQuote) => q.subject || "Custom request";

export function quoteReceivedMail(s: Settings, q: MailQuote): Rendered {
  const t = mailTheme(s);
  const name = firstName(q.name);
  const rows = { "You need": quoteTitle(q), Quantity: q.quantity, "Needed by": q.neededBy ? fmtDate(q.neededBy) : null, Details: q.details };
  const lead = q.phone
    ? `Hi ${esc(name)}, thanks for asking! We'll call or WhatsApp you on <strong>${esc(q.phone)}</strong> with a price, usually within one working day.`
    : `Hi ${esc(name)}, thanks for asking! We'll reply with a price, usually within one working day.`;
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp.replace(/\D/g, "")}` : null;
  const content = [
    h1(t, "We got your request"),
    p(lead),
    details(t, rows),
    p("In a hurry? Message us on WhatsApp and we'll reply faster."),
    wa ? button(t, wa, "Chat on WhatsApp") : "",
  ].join("");
  return {
    subject: `We got your request · ${s.store_name}`,
    html: layout(s, t, { preheader: "Thanks for your quote request. We'll get back to you with a price soon.", content }),
    text: plain(s, [
      "We got your request",
      lead.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"),
      "",
      ...Object.entries(rows).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
      wa && `\nChat on WhatsApp: ${wa}`,
    ]),
  };
}

export function welcomeMail(s: Settings, c: { name: string; email: string }): Rendered {
  const t = mailTheme(s);
  const name = firstName(c.name);
  const perks = ["Order online and check out faster with saved addresses", "Track every order and download GST invoices", "Reorder past purchases in one tap", "See offers and coupons for members"];
  const shop = absUrl("/shop");
  const content = [
    h1(t, `Welcome, ${name}!`),
    p(`Your ${esc(s.store_name)} account is ready. With it you can:`),
    `<ul style="margin:12px 0 0;padding-left:20px;">${perks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`,
    button(t, shop, "Start shopping"),
    small(t, `You signed up with ${esc(c.email)}.`),
  ].join("");
  return {
    subject: `Welcome to ${s.store_name}`,
    html: layout(s, t, { preheader: "Your account is ready. Order online, track orders and download invoices.", content }),
    text: plain(s, [`Welcome, ${name}!`, `Your ${s.store_name} account is ready. With it you can:`, ...perks.map((x) => `- ${x}`), "", `Start shopping: ${shop}`]),
  };
}

export function passwordResetMail(s: Settings, opts: { name: string | null; link: string; subject: string; body: string; button: string; ignore: string }): Rendered {
  const t = mailTheme(s);
  const greeting = `Hi ${opts.name ? firstName(opts.name) : "there"},`;
  const content = [h1(t, opts.subject), p(`${esc(greeting)} ${html(opts.body)}`), button(t, opts.link, opts.button), small(t, esc(opts.ignore))].join("");
  return {
    subject: `${opts.subject} · ${s.store_name}`,
    html: layout(s, t, { preheader: opts.subject, content }),
    text: plain(s, [greeting, opts.body, "", opts.link, "", opts.ignore]),
  };
}

// ─── To the shop ───

export type ShopAlert = {
  heading: string;
  intro: string;
  details?: Record<string, string | number | null | undefined>;
  buttonUrl?: string;
  buttonLabel?: string;
};

export function shopAlertMail(s: Settings, a: ShopAlert): Rendered {
  const t = mailTheme(s);
  const url = a.buttonUrl ? absUrl(a.buttonUrl) : null;
  const content = [h1(t, a.heading, 20), p(esc(a.intro)), a.details ? details(t, a.details) : "", url ? button(t, url, a.buttonLabel ?? "Open") : ""].join("");
  return {
    subject: a.heading,
    html: layout(s, t, { preheader: a.intro, content, helpStrip: false }),
    text: plain(s, [a.heading, "", a.intro, "", ...Object.entries(a.details ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => `${k}: ${v}`), url && `\n${a.buttonLabel ?? "Open"}: ${url}`]),
  };
}
