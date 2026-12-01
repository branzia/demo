import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { db } from "@/lib/db";
import { like } from "@/lib/search";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, QuoteStatus, WhatsAppCampaignStatus } from "@/generated/prisma/enums";
import { can, type AdminWithRole } from "@/modules/team/access";
import type { Permission } from "@/modules/team/permissions";
import { NEEDS_ACTION, ORDER_STATUS, QUOTE_STATUS, DELIVERY_LABEL, PAYMENT_LABEL, nextStatus, paymentLabel } from "@/modules/orders/status";
import { CAMPAIGN_STATUS, acceptedCount, deliveryRate, money } from "@/modules/whatsapp/labels";
import { shopDate, shopParts, startOfShopDay } from "@/modules/insights/shop-insights";

/**
 * The read-only "Shop Assistant" MCP server behind /mcp/shop. A fresh server is built per
 * request for the signed-in admin, and each tool is only listed when the admin's role also
 * allows that section (Owners see every tool), like the matching admin pages.
 */

const inr = (v: unknown) => money(Number(v ?? 0));
const when = (d: Date | null | undefined) =>
  d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
const day = (d: Date | null | undefined) => (d ? d.toLocaleDateString("en-IN", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" }) : null);

const result = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const failure = (text: string) => ({ content: [{ type: "text" as const, text }], isError: true });
const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

// ───────── Presenters ─────────

type OrderRow = Prisma.OrderGetPayload<{ include: { _count: { select: { items: true } } } }>;

function orderRow(o: OrderRow) {
  return {
    number: o.number,
    placed_at: when(o.createdAt),
    customer: o.customerName,
    phone: o.phone,
    status: ORDER_STATUS[o.status].label,
    items: o._count.items,
    total: inr(o.total),
    payment: paymentLabel(o.paymentMethod, o.paymentStatus),
    payment_method: PAYMENT_LABEL[o.paymentMethod],
    delivery: DELIVERY_LABEL[o.deliveryMethod],
  };
}

const orderDetail = {
  items: { orderBy: { id: "asc" } },
  proofs: { orderBy: { createdAt: "asc" } },
  history: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.OrderInclude;

function orderFull(o: Prisma.OrderGetPayload<{ include: typeof orderDetail }>) {
  const next = nextStatus(o.status, o.deliveryMethod);
  const hasCourier = o.courierAwb || o.courierName || o.courierStatus;
  return {
    number: o.number,
    placed_at: when(o.createdAt),
    source: o.source,
    status: ORDER_STATUS[o.status].label,
    next_status: next ? ORDER_STATUS[next].label : null,
    customer: { name: o.customerName, phone: o.phone, email: o.email, company: o.company, gstin: o.gstin },
    delivery: DELIVERY_LABEL[o.deliveryMethod],
    address: o.address,
    items: o.items.map((i) => ({
      name: i.name,
      sku: i.sku,
      details: i.summary,
      notes: i.notes,
      quantity: i.quantity,
      unit_price: i.unitPrice === null ? "Quote" : inr(i.unitPrice),
      price: i.price === null ? "Quote" : inr(i.price),
    })),
    totals: {
      subtotal: inr(o.subtotal),
      discount: Number(o.discount) ? inr(o.discount) : null,
      coupon: o.couponCode,
      delivery_fee: inr(o.deliveryFee),
      cod_fee: Number(o.codFee) ? inr(o.codFee) : null,
      design_fee: Number(o.designFee) ? inr(o.designFee) : null,
      total: inr(o.total),
      has_quote_items: o.hasQuote,
    },
    payment: {
      method: PAYMENT_LABEL[o.paymentMethod],
      status: paymentLabel(o.paymentMethod, o.paymentStatus),
      reference: o.paymentReference,
      paid_at: when(o.paidAt),
    },
    courier: hasCourier
      ? { courier: o.courierName, awb: o.courierAwb, status: o.courierStatus, tracking_url: o.courierTrackingUrl, charge: o.courierCharge === null ? null : inr(o.courierCharge) }
      : null,
    proofs: o.proofs.map((p) => ({
      sent_at: when(p.createdAt),
      status: { pending: "Waiting for customer", approved: "Approved", changes_requested: "Changes requested" }[p.status],
      note: p.note,
      customer_comment: p.customerComment,
      replied_at: when(p.respondedAt),
    })),
    history: o.history.map((h) => ({ status: ORDER_STATUS[h.status].label, note: h.note, by: h.by, at: when(h.createdAt) })),
    admin_notes: o.adminNotes,
  };
}

// ───────── Tools ─────────

type Tool = (server: McpServer, admin: AdminWithRole) => void;

const ORDER_STATUSES = Object.values(OrderStatus) as [OrderStatus, ...OrderStatus[]];

const tools: { permission: Permission; register: Tool }[] = [
  {
    permission: "orders.view",
    register: (server, admin) =>
      server.registerTool(
        "shop-summary",
        {
          title: "Shop summary",
          description:
            "How the shop is doing right now: orders and revenue today and this month, orders waiting for the shop to act, proofs waiting for customer approval, cash-on-delivery still to collect, and new quote requests. Amounts are in Indian rupees.",
          annotations: readOnly,
        },
        async () => {
          const now = new Date();
          const { y, m } = shopParts(now);
          const live = { status: { not: OrderStatus.cancelled } } satisfies Prisma.OrderWhereInput;
          const period = (from: Date) => db.order.aggregate({ where: { ...live, createdAt: { gte: from } }, _count: true, _sum: { total: true } });
          const [today, month, needsAction, awaitingProof, cod, newQuotes] = await Promise.all([
            period(startOfShopDay(now)),
            period(shopDate(y, m, 1)),
            db.order.count({ where: { status: { in: NEEDS_ACTION } } }),
            db.order.count({ where: { status: OrderStatus.proof_sent } }),
            db.order.aggregate({ where: { ...live, paymentMethod: "cod", paymentStatus: "pending" }, _sum: { total: true } }),
            can(admin, "quotes.view") ? db.quoteRequest.count({ where: { status: QuoteStatus.new } }) : null,
          ]);
          return result({
            today: { orders: today._count, revenue: inr(today._sum.total) },
            this_month: { orders: month._count, revenue: inr(month._sum.total) },
            needs_action: needsAction,
            awaiting_proof_approval: awaitingProof,
            cod_to_collect: inr(cod._sum.total),
            ...(newQuotes !== null && { new_quote_requests: newQuotes }),
          });
        },
      ),
  },
  {
    permission: "orders.view",
    register: (server) =>
      server.registerTool(
        "list-orders",
        {
          title: "List orders",
          description:
            'Lists shop orders, newest first (up to 25). Filter by status ("open" = not delivered or cancelled), period, payment, or search by order number, customer name or phone. Use get-order for the full details of one order.',
          inputSchema: {
            status: z.enum(["open", ...ORDER_STATUSES]).optional().describe('"open" for every order still in progress, or one exact status.'),
            period: z.enum(["today", "week", "month"]).optional().describe("Placed today, in the last 7 days, or this calendar month."),
            payment: z.enum(["cod_pending", "paid", "unpaid"]).optional().describe("cod_pending = cash on delivery not yet collected."),
            search: z.string().max(100).optional().describe("Order number, customer name or phone."),
          },
          annotations: readOnly,
        },
        async ({ status, period, payment, search }) => {
          const now = new Date();
          const { y, m } = shopParts(now);
          const and: Prisma.OrderWhereInput[] = [];
          if (status === "open") and.push({ status: { notIn: [OrderStatus.delivered, OrderStatus.cancelled] } });
          else if (status) and.push({ status });
          if (period === "today") and.push({ createdAt: { gte: startOfShopDay(now) } });
          if (period === "week") and.push({ createdAt: { gte: new Date(startOfShopDay(now).getTime() - 6 * 86_400_000) } });
          if (period === "month") and.push({ createdAt: { gte: shopDate(y, m, 1) } });
          if (payment === "cod_pending") and.push({ paymentMethod: "cod", paymentStatus: "pending", status: { not: OrderStatus.cancelled } });
          if (payment === "paid") and.push({ paymentStatus: "paid" });
          if (payment === "unpaid") and.push({ paymentStatus: { not: "paid" }, status: { not: OrderStatus.cancelled } });
          const q = search?.trim();
          if (q) and.push({ OR: [{ number: like(q) }, { customerName: like(q) }, { phone: like(q) }] });

          const orders = await db.order.findMany({
            where: { AND: and },
            include: { _count: { select: { items: true } } },
            orderBy: { createdAt: "desc" },
            take: 25,
          });
          return result({ count: orders.length, orders: orders.map(orderRow) });
        },
      ),
  },
  {
    permission: "orders.view",
    register: (server) =>
      server.registerTool(
        "get-order",
        {
          title: "Order details",
          description:
            "Full details of one order by its order number: customer, address, items, totals, payment, courier, proofs, status history and the next status.",
          inputSchema: { number: z.string().min(1).max(50).describe("The order number shown to the customer.") },
          annotations: readOnly,
        },
        async ({ number }) => {
          const order = await db.order.findFirst({ where: { number: { equals: number.trim(), mode: "insensitive" } }, include: orderDetail });
          if (!order) return failure(`No order found with number ${number}. Use list-orders with a search to find it.`);
          return result(orderFull(order));
        },
      ),
  },
  {
    permission: "quotes.view",
    register: (server) =>
      server.registerTool(
        "list-quote-requests",
        {
          title: "List quote requests",
          description: "Lists price/quote requests from the website and social media, newest first (up to 25), optionally by status.",
          inputSchema: {
            status: z.enum(Object.values(QuoteStatus) as [QuoteStatus, ...QuoteStatus[]]).optional().describe("new = not yet handled."),
          },
          annotations: readOnly,
        },
        async ({ status }) => {
          const quotes = await db.quoteRequest.findMany({
            where: status ? { status } : {},
            include: { product: { select: { name: true } }, category: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            take: 25,
          });
          return result({
            count: quotes.length,
            quote_requests: quotes.map((q) => ({
              received_at: when(q.createdAt),
              name: q.name,
              phone: q.phone,
              email: q.email,
              product: q.product?.name ?? null,
              category: q.category?.name ?? null,
              subject: q.subject,
              quantity: q.quantity,
              needed_by: day(q.neededBy),
              details: q.details,
              status: QUOTE_STATUS[q.status].label,
              source: q.source,
              quoted_amount: q.quotedAmount === null ? null : inr(q.quotedAmount),
              admin_notes: q.adminNotes,
            })),
          });
        },
      ),
  },
  {
    permission: "catalog.view",
    register: (server) =>
      server.registerTool(
        "search-products",
        {
          title: "Search products",
          description:
            "Searches the product catalog by name, with prices and availability (up to 50). Set low_stock_below to instead list variants whose tracked stock is below that quantity.",
          inputSchema: {
            search: z.string().max(100).optional().describe("Part of the product name."),
            low_stock_below: z.number().int().min(1).max(100000).optional().describe("List variants with tracked stock below this quantity instead of searching."),
          },
          annotations: readOnly,
        },
        async ({ search, low_stock_below }) => {
          if (low_stock_below !== undefined) {
            const variants = await db.productVariant.findMany({
              where: { stockQty: { not: null, lt: low_stock_below } },
              include: { product: { select: { name: true } } },
              orderBy: { stockQty: "asc" },
              take: 50,
            });
            return result({
              count: variants.length,
              low_stock: variants.map((v) => ({ product: v.product.name, sku: v.sku, options: v.options, stock_qty: v.stockQty })),
            });
          }

          const q = search?.trim();
          const products = await db.product.findMany({
            where: q ? { name: like(q) } : {},
            include: { category: { select: { name: true } }, variants: { orderBy: { sortOrder: "asc" } } },
            orderBy: { name: "asc" },
            take: 50,
          });
          return result({
            count: products.length,
            products: products.map((p) => ({
              name: p.name,
              category: p.category.name,
              available: p.isAvailable,
              quote_only: p.isQuote,
              price: p.isQuote ? "On quote" : p.minPrice === null ? null : Number(p.minPrice) === Number(p.maxPrice ?? p.minPrice) ? inr(p.minPrice) : `${inr(p.minPrice)} – ${inr(p.maxPrice)}`,
              variants: p.variants.map((v) => ({
                sku: v.sku,
                options: v.options,
                price: v.price === null ? null : inr(v.price),
                mrp: v.mrp === null ? null : inr(v.mrp),
                stock_qty: v.stockQty ?? "Not tracked",
                available: v.isAvailable,
              })),
            })),
          });
        },
      ),
  },
  {
    permission: "whatsapp.view",
    register: (server) =>
      server.registerTool(
        "whatsapp-campaigns",
        {
          title: "WhatsApp campaign report",
          description:
            "Reports on WhatsApp broadcast campaigns, newest first (up to 20): audience size, sent, delivered, read, failed, replies, delivery rate and cost in rupees.",
          inputSchema: {
            status: z.enum(Object.values(WhatsAppCampaignStatus) as [WhatsAppCampaignStatus, ...WhatsAppCampaignStatus[]]).optional(),
          },
          annotations: readOnly,
        },
        async ({ status }) => {
          const campaigns = await db.whatsAppCampaign.findMany({
            where: status ? { status } : {},
            include: { template: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            take: 20,
          });
          return result({
            count: campaigns.length,
            campaigns: campaigns.map((c) => ({
              name: c.name,
              template: c.template?.name ?? null,
              status: CAMPAIGN_STATUS[c.status].label,
              scheduled_at: when(c.scheduledAt),
              completed_at: when(c.completedAt),
              recipients: c.recipientsCount,
              sent: acceptedCount(c),
              delivered: c.deliveredCount + c.readCount,
              read: c.readCount,
              failed: c.failedCount,
              skipped: c.skippedCount,
              replies: c.repliesCount,
              delivery_rate_percent: deliveryRate(c),
              estimated_cost: money(Number(c.estimatedCost), c.currency),
              actual_cost: Number(c.actualCost) ? money(Number(c.actualCost), c.currency) : null,
            })),
          });
        },
      ),
  },
];

export function shopServer(admin: AdminWithRole, storeName: string): McpServer {
  const server = new McpServer(
    { name: "shop-assistant", title: `${storeName} · Shop Assistant`, version: "1.0.0" },
    {
      instructions: `Answers questions about ${storeName}, an online shop in India: orders, quote requests, the product catalog and stock, and WhatsApp broadcast results. Everything is read-only. Amounts are Indian rupees; dates are in the shop's local time (IST). Start with shop-summary for a quick overview, list-orders to find orders, and get-order for one order's full details.`,
    },
  );
  for (const tool of tools) if (can(admin, tool.permission)) tool.register(server, admin);
  return server;
}
