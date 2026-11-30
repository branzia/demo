import type { Metadata } from "next";
import Link from "next/link";
import { ArrowPathIcon, BanknotesIcon, ClockIcon, EyeIcon, ShoppingBagIcon, WalletIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import type { DeliveryMethod, OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { formatInr } from "@/modules/catalog/pricing";
import { dashboardSummary } from "@/modules/insights/shop-insights";
import { DELIVERY_LABEL, NEEDS_ACTION, ORDER_STATUS, PAYMENT_LABEL, paymentLabel } from "@/modules/orders/status";
import { bulkOrderStatus } from "@/modules/orders/admin-actions";
import { fmtShort } from "@/modules/customers/orders";
import { StatRow } from "@/components/admin/stat-tile";
import { Tabs } from "@/components/admin/tabs";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { FilterMenu } from "@/components/admin/filter-menu";
import { ActionModal } from "@/components/admin/action-modal";
import { RowCheckbox, SelectAll } from "@/components/admin/select-all";
import { Checkbox, cx, Field, PageHeader, Select, Table, Textarea } from "@/components/ui";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Orders" };

const TABS: { key: string; label: string; where: Prisma.OrderWhereInput; proofOnly?: boolean }[] = [
  { key: "all", label: "All", where: {} },
  { key: "action", label: "Needs action", where: { status: { in: NEEDS_ACTION } } },
  { key: "proof", label: "Waiting for customer", where: { status: "proof_sent" }, proofOnly: true },
  { key: "processing", label: "Processing", where: { status: "processing" } },
  { key: "dispatch", label: "Ready / out", where: { status: { in: ["ready", "shipped"] } } },
  { key: "done", label: "Delivered", where: { status: "delivered" } },
  { key: "cancelled", label: "Cancelled", where: { status: "cancelled" } },
];

const SHORT_PAY: Record<PaymentMethod, string> = { razorpay: "Online", cod: "COD", upi: "UPI", bank: "Bank", shop: "At shop" };
const PAY_STATUS: Record<PaymentStatus, string> = { pending: "Pending", paid: "Paid", failed: "Failed", refunded: "Refunded" };
const BADGE: Record<OrderStatus, string> = {
  placed: "bg-amber-50 text-amber-700 ring-amber-600/20",
  proof_sent: "bg-sky-50 text-sky-700 ring-sky-600/20",
  proof_approved: "bg-primary-50 text-primary-700 ring-primary-600/20",
  confirmed: "bg-teal-50 text-teal-700 ring-teal-600/20",
  processing: "bg-violet-50 text-violet-700 ring-violet-600/20",
  ready: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  shipped: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  delivered: "bg-green-50 text-green-700 ring-green-600/20",
  cancelled: "bg-red-50 text-red-700 ring-red-600/10",
};

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const pick = <T extends string>(v: string | undefined, allowed: readonly T[]): T | undefined => (allowed.includes(v as T) ? (v as T) : undefined);

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const admin = await requireAdmin("orders.view");
  const sp = await searchParams;
  const s = await getSettings();
  const tabs = TABS.filter((t) => !t.proofOnly || s.feature_proofs);
  const q = one(sp.q)?.trim() ?? "";
  const tab = tabs.find((t) => t.key === one(sp.tab)) ?? tabs[0];
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);

  // Filters
  const f = {
    status: pick(one(sp.status), Object.keys(ORDER_STATUS) as OrderStatus[]),
    pay: pick(one(sp.pay), Object.keys(PAYMENT_LABEL) as PaymentMethod[]),
    paid: pick(one(sp.paid), Object.keys(PAY_STATUS) as PaymentStatus[]),
    delivery: pick(one(sp.delivery), Object.keys(DELIVERY_LABEL) as DeliveryMethod[]),
    cod: one(sp.cod) === "1",
    quote: one(sp.quote) === "1",
  };
  const activeFilters = [f.status, f.pay, f.paid, f.delivery, f.cod || undefined, f.quote || undefined].filter(Boolean).length;

  const where: Prisma.OrderWhereInput = {
    AND: [
      tab.where,
      f.status ? { status: f.status } : {},
      f.pay ? { paymentMethod: f.pay } : {},
      f.paid ? { paymentStatus: f.paid } : {},
      f.delivery ? { deliveryMethod: f.delivery } : {},
      f.cod ? { paymentMethod: "cod", paymentStatus: "pending", status: { not: "cancelled" } } : {},
      f.quote ? { hasQuote: true } : {},
      q ? { OR: [{ number: like(q) }, { customerName: like(q) }, { phone: like(q) }, { company: like(q) }] } : {},
    ],
  };

  const [orders, total, summary, actionCount, proofCount] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage, include: { _count: { select: { items: true } } } }),
    db.order.count({ where }),
    dashboardSummary(),
    db.order.count({ where: { status: { in: NEEDS_ACTION } } }),
    db.order.count({ where: { status: "proof_sent" } }),
  ]);
  const canEdit = can(admin, "orders.edit");

  const filterParams: Record<string, string | undefined> = {
    status: f.status,
    pay: f.pay,
    paid: f.paid,
    delivery: f.delivery,
    cod: f.cod ? "1" : undefined,
    quote: f.quote ? "1" : undefined,
  };
  const link = (p: { page?: number; perPage?: number; tab?: string; noFilters?: boolean }) => {
    const params = new URLSearchParams();
    const t = p.tab ?? tab.key;
    if (t !== "all") params.set("tab", t);
    if (q) params.set("q", q);
    if (!p.noFilters) for (const [k, v] of Object.entries(filterParams)) if (v) params.set(k, v);
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const str = params.toString();
    return `/admin/orders${str ? `?${str}` : ""}`;
  };

  const statusChoices = (Object.keys(ORDER_STATUS) as OrderStatus[]).filter((k) => s.feature_proofs || !ORDER_STATUS[k].proofOnly);
  const BULK = "bulk-orders";

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Orders", href: "/admin/orders" }, { label: "List" }]}
        title="Orders"
        description="Every order from the website — confirm, pack and deliver."
      />
      <div className="space-y-6">
        <StatRow
          tiles={[
            {
              label: "Needs action",
              icon: ClockIcon,
              color: "amber",
              value: summary.action.toLocaleString("en-IN"),
              sub: summary.action > 0 ? `${formatInr(summary.actionValue)} waiting` : "All caught up",
              pulse: summary.action > 0,
            },
            { label: "Orders today", icon: ShoppingBagIcon, color: "sky", value: summary.ordersToday.toLocaleString("en-IN"), sub: `${summary.orders7d} in 7 days` },
            {
              label: "Revenue this month",
              icon: BanknotesIcon,
              color: "teal",
              value: formatInr(summary.revenueMonth),
              sub: summary.revenueChange === null ? "All orders except cancelled" : `${summary.revenueChange >= 0 ? "+" : ""}${summary.revenueChange}% vs last month`,
            },
            { label: "COD to collect", icon: WalletIcon, color: "indigo", value: formatInr(summary.codDue), sub: `${summary.codDueCount} ${summary.codDueCount === 1 ? "order" : "orders"}` },
          ]}
        />
        <Tabs
          active={tab.key}
          tabs={tabs.map((t) => ({
            key: t.key,
            label: t.label,
            href: link({ tab: t.key }),
            badge: t.key === "action" ? actionCount || null : t.key === "proof" ? proofCount || null : null,
            badgeTone: t.key === "action" ? "red" : "gray",
          }))}
        />
        <Table
          toolbar={
            <>
              {canEdit && (
                <div className="me-auto">
                  <ActionModal
                    label="Update status"
                    icon={<ArrowPathIcon />}
                    formId={BULK}
                    disabledText="Tick the orders you want to update first."
                    submitLabel="Update"
                    description="The new status is applied to every ticked order."
                    action={bulkOrderStatus}
                  >
                    <Field label="Status" htmlFor="bulk-status" required>
                      <Select id="bulk-status" name="status" required defaultValue="">
                        <option value="" disabled>Select an option</option>
                        {statusChoices.map((k) => (
                          <option key={k} value={k}>{ORDER_STATUS[k].label}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Note" htmlFor="bulk-note">
                      <Textarea id="bulk-note" name="note" rows={2} className="min-h-0" />
                    </Field>
                  </ActionModal>
                </div>
              )}
              <TableSearch q={q} placeholder="Search" keep={{ tab: tab.key === "all" ? undefined : tab.key, ...filterParams }} />
              <FilterMenu active={activeFilters} keep={{ tab: tab.key === "all" ? undefined : tab.key, q: q || undefined }} resetHref={link({ noFilters: true })}>
                <Field label="Status" htmlFor="f-status">
                  <Select id="f-status" name="status" defaultValue={f.status ?? ""}>
                    <option value="">All</option>
                    {statusChoices.map((k) => (
                      <option key={k} value={k}>{ORDER_STATUS[k].label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Payment method" htmlFor="f-pay">
                  <Select id="f-pay" name="pay" defaultValue={f.pay ?? ""}>
                    <option value="">All</option>
                    {(Object.keys(PAYMENT_LABEL) as PaymentMethod[]).map((k) => (
                      <option key={k} value={k}>{PAYMENT_LABEL[k]}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Payment status" htmlFor="f-paid">
                  <Select id="f-paid" name="paid" defaultValue={f.paid ?? ""}>
                    <option value="">All</option>
                    {(Object.keys(PAY_STATUS) as PaymentStatus[]).map((k) => (
                      <option key={k} value={k}>{PAY_STATUS[k]}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Delivery method" htmlFor="f-delivery">
                  <Select id="f-delivery" name="delivery" defaultValue={f.delivery ?? ""}>
                    <option value="">All</option>
                    {(Object.keys(DELIVERY_LABEL) as DeliveryMethod[]).map((k) => (
                      <option key={k} value={k}>{DELIVERY_LABEL[k]}</option>
                    ))}
                  </Select>
                </Field>
                <Checkbox name="cod" value="1" label="COD to collect" defaultChecked={f.cod} />
                <Checkbox name="quote" value="1" label="Has quote items" defaultChecked={f.quote} />
              </FilterMenu>
            </>
          }
          head={[
            ...(canEdit ? [<SelectAll key="all" formId={BULK} />] : []),
            "Order",
            "Customer",
            <span key="i" className="block text-center">Items</span>,
            <span key="t" className="block text-end">Total</span>,
            "Status",
            "Payment",
            "Delivery",
            "",
          ]}
          empty={orders.length ? undefined : "No orders here"}
          emptyText="Share your website link — orders appear here the moment a customer checks out."
          emptyIcon={ShoppingBagIcon}
          footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
        >
          {orders.map((o) => {
            const paid = o.paymentStatus === "paid";
            return (
              <tr key={o.id} className="transition hover:bg-gray-50">
                {canEdit && (
                  <td className="w-4">
                    <RowCheckbox formId={BULK} value={o.id} />
                  </td>
                )}
                <td>
                  <Link href={`/admin/orders/${o.id}`} className="font-semibold hover:text-primary-600">{o.number}</Link>
                  <p className="text-gray-500">{fmtShort(o.createdAt)}</p>
                </td>
                <td className="max-w-64 whitespace-normal">
                  <span className="font-medium">{o.customerName}</span>
                  <p className="truncate text-gray-500">
                    {o.phone}
                    {o.company ? ` · ${o.company}` : ""}
                  </p>
                </td>
                <td className="text-center">{o._count.items}</td>
                <td className="text-end tabular-nums">
                  {formatInr(o.total)}
                  {o.hasQuote ? " + Q" : ""}
                </td>
                <td>
                  <span className={cx("inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset", BADGE[o.status])}>{ORDER_STATUS[o.status].label}</span>
                </td>
                <td>
                  <span className={paid ? "text-green-600" : "text-amber-600"}>{SHORT_PAY[o.paymentMethod]}</span>
                  <p className={cx("text-xs", paid ? "text-green-600/80" : "text-amber-600/80")}>{paymentLabel(o.paymentMethod, o.paymentStatus)}</p>
                </td>
                <td className="text-gray-600">{DELIVERY_LABEL[o.deliveryMethod]}</td>
                <td className="w-10 text-end">
                  <Link href={`/admin/orders/${o.id}`} className="inline-flex rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600" title="View" aria-label={`View order ${o.number}`}>
                    <EyeIcon className="size-5" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </Table>
      </div>
    </>
  );
}
