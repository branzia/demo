import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { formatInr } from "@/modules/catalog/pricing";
import { DELIVERY_LABEL, ORDER_STATUS, PAYMENT_LABEL, QUOTE_STATUS, nextStatus, paymentLabel } from "@/modules/orders/status";
import { ago } from "@/components/admin/time";
import { signedUrl } from "./api";

/** JSON shapes for the shop app (the original Api\Present). Money comes as a number and a formatted string. */

/** Status colours for the app, matching the admin badges. */
const STATUS_HEX: Record<OrderStatus, string> = {
  placed: "#d97706",
  proof_sent: "#0284c7",
  proof_approved: "#16a34a",
  confirmed: "#0d9488",
  processing: "#7c3aed",
  ready: "#4f46e5",
  shipped: "#6366f1",
  delivered: "#059669",
  cancelled: "#e11d48",
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const abs = (origin: string, url: string | null | undefined) => (url ? (/^https?:\/\//.test(url) ? url : origin + url) : null);
const at = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export const status = (s: OrderStatus) => ({ value: s, label: ORDER_STATUS[s].label, color: STATUS_HEX[s] });
export const allStatuses = () => (Object.keys(ORDER_STATUS) as OrderStatus[]).map(status);

type OrderRow = Prisma.OrderGetPayload<{ include: { _count: { select: { items: true } } } }>;

export function orderRow(o: OrderRow) {
  return {
    id: o.id,
    number: o.number,
    customer_name: o.customerName,
    phone: o.phone,
    status: status(o.status),
    total: num(o.total),
    total_fmt: formatInr(o.total) + (o.hasQuote ? " + quote" : ""),
    payment: { method: o.paymentMethod, method_label: PAYMENT_LABEL[o.paymentMethod], status: o.paymentStatus, label: paymentLabel(o.paymentMethod, o.paymentStatus) },
    delivery_method: o.deliveryMethod,
    items_count: o._count.items,
    created_at: o.createdAt.toISOString(),
    created_human: ago(o.createdAt),
  };
}

export const orderInclude = {
  _count: { select: { items: true } },
  items: { orderBy: { id: "asc" } },
  history: { orderBy: { createdAt: "asc" } },
  proofs: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.OrderInclude;

type FullOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

function addressLine(a: unknown): string | null {
  if (!a || typeof a !== "object") return null;
  const x = a as Record<string, unknown>;
  const parts = [x.line, x.city, x.state].filter((p) => typeof p === "string" && p.trim()) as string[];
  const line = parts.join(", ") + (x.pincode ? ` - ${x.pincode}` : "");
  return line.trim() || null;
}

export function order(o: FullOrder, origin: string) {
  const next = nextStatus(o.status, o.deliveryMethod);
  return {
    ...orderRow(o),
    email: o.email,
    company: o.company,
    gstin: o.gstin,
    address: addressLine(o.address),
    delivery_label: DELIVERY_LABEL[o.deliveryMethod],
    subtotal: num(o.subtotal),
    discount: num(o.discount),
    coupon_code: o.couponCode,
    delivery_fee: num(o.deliveryFee),
    cod_fee: num(o.codFee),
    design_fee: num(o.designFee),
    payment_reference: o.paymentReference,
    courier: o.courierAwb
      ? { name: o.courierName, awb: o.courierAwb, status: o.courierStatus, tracking_url: o.courierTrackingUrl, label_url: o.courierLabelUrl }
      : null,
    admin_notes: o.adminNotes,
    items: o.items.map((i) => ({
      id: i.id,
      name: i.name,
      summary: i.summary,
      notes: i.notes,
      quantity: i.quantity,
      price: num(i.price),
      price_fmt: i.price === null ? "Quote" : formatInr(i.price),
      files: (Array.isArray(i.files) ? (i.files as unknown[]) : []).filter((f): f is string => typeof f === "string").map((f) => abs(origin, f)),
    })),
    history: o.history.map((h) => ({ status: status(h.status), note: h.note, by: h.by, at: h.createdAt.toISOString(), at_fmt: at(h.createdAt) })),
    proofs: o.proofs.map((p) => ({
      id: p.id,
      url: signedUrl(origin, `/api/app/orders/${o.id}/proofs/${p.id}`),
      is_pdf: /\.pdf$/i.test(p.filePath),
      note: p.note,
      status: p.status,
      customer_comment: p.customerComment,
      at_fmt: at(p.createdAt),
    })),
    next_status: next ? status(next) : null,
    statuses: allStatuses(),
    invoice_url: signedUrl(origin, `/api/app/orders/${o.id}/invoice`),
    whatsapp_url: `https://wa.me/91${o.phone.replace(/\D/g, "").slice(-10)}`,
  };
}

type Quote = Prisma.QuoteRequestGetPayload<{ include: { product: { select: { name: true } }; category: { select: { name: true } } } }>;

export function quote(q: Quote) {
  return {
    id: q.id,
    name: q.name,
    phone: q.phone,
    email: q.email,
    title: q.subject || q.product?.name || q.category?.name || "Enquiry",
    quantity: q.quantity,
    needed_by: q.neededBy ? q.neededBy.toLocaleDateString("en-IN", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" }) : null,
    details: q.details,
    source: q.source,
    status: { value: q.status, label: QUOTE_STATUS[q.status].label },
    quoted_amount: num(q.quotedAmount),
    admin_notes: q.adminNotes,
    social_contact_id: q.socialContactId,
    created_human: ago(q.createdAt),
    created_at: q.createdAt.toISOString(),
  };
}

type Product = Prisma.ProductGetPayload<{ include: { category: { select: { name: true } }; variants: true } }>;

export function product(p: Product, origin: string) {
  const hasOptions = p.variants.length > 1;
  const single = hasOptions ? null : p.variants[0];
  const from = num(p.minPrice);
  const range = from !== null && num(p.maxPrice) !== null && num(p.maxPrice)! > from;
  return {
    id: p.id,
    name: p.name,
    category: p.category.name,
    image: abs(origin, p.image),
    is_available: p.isAvailable,
    is_quote: p.isQuote,
    is_featured: p.isFeatured,
    has_options: hasOptions,
    variants: p.variants.length,
    price: p.isQuote ? null : from,
    mrp: num(single?.mrp),
    stock_qty: hasOptions ? null : (single?.stockQty ?? null),
    quantity_discounts: Array.isArray(p.quantityDiscounts) ? p.quantityDiscounts : [],
    custom_options: Array.isArray(p.customOptions) ? p.customOptions.length : 0,
    from_fmt: p.isQuote || from === null ? "Quote" : `${range ? "From " : ""}${formatInr(from)}`,
    url: `${origin}/p/${p.slug}`,
  };
}

type Customer = Prisma.CustomerGetPayload<object> & { ordersCount: number; totalSpent: number };

export function customer(c: Customer) {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    company: c.company,
    gstin: c.gstin,
    orders_count: c.ordersCount,
    total_spent: formatInr(c.totalSpent),
    since: c.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "short", year: "numeric" }),
  };
}
