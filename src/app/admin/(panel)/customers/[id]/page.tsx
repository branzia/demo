import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BanknotesIcon, MapPinIcon, PencilSquareIcon, ReceiptPercentIcon, ShoppingBagIcon } from "@heroicons/react/24/outline";
import { ChatBubbleOvalLeftIcon, PhoneIcon } from "@heroicons/react/16/solid";
import type { OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { formatInr } from "@/modules/catalog/pricing";
import { DELIVERY_LABEL, ORDER_STATUS } from "@/modules/orders/status";
import { fmtDate, fmtDateTime, initials } from "@/modules/customers/orders";
import { saveCustomer } from "@/modules/customers/admin-actions";
import { ActionModal } from "@/components/admin/action-modal";
import { StatTile } from "@/components/admin/stat-tile";
import { ago } from "@/components/admin/time";
import { cx, PageHeader } from "@/components/ui";
import { CustomerFields } from "../customer-fields";

export async function generateMetadata({ params }: PageProps<"/admin/customers/[id]">): Promise<Metadata> {
  const c = await db.customer.findUnique({ where: { id: Number((await params).id) || 0 }, select: { name: true } });
  return { title: c?.name ?? "Customer" };
}

const card = "rounded-2xl border border-black/6 bg-white/80 shadow-[0_1px_2px_rgba(23,33,31,0.05)] backdrop-blur-xl";
const PILL: Record<OrderStatus, string> = {
  placed: "bg-amber-50 text-amber-700",
  proof_sent: "bg-sky-50 text-sky-700",
  proof_approved: "bg-primary-50 text-primary-700",
  confirmed: "bg-teal-50 text-teal-700",
  processing: "bg-violet-50 text-violet-700",
  ready: "bg-indigo-50 text-indigo-700",
  shipped: "bg-indigo-50 text-indigo-700",
  delivered: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-rose-50 text-rose-700",
};

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const admin = await requireAdmin("customers.view");
  const id = Number((await params).id);
  const customer = Number.isInteger(id)
    ? await db.customer.findUnique({
        where: { id },
        include: {
          addresses: { orderBy: [{ isDefault: "desc" }, { id: "asc" }] },
          orders: { orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } } },
        },
      })
    : null;
  if (!customer) notFound();

  const orders = customer.orders;
  const live = orders.filter((o) => o.status !== "cancelled");
  const spent = live.reduce((sum, o) => sum + Number(o.total), 0);
  const phone = (customer.phone ?? "").replace(/\D+/g, "").slice(-10);
  const canSeeOrders = can(admin, "orders.view");

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Customers", href: "/admin/customers" }, { label: customer.name }, { label: "View" }]}
        title={customer.name}
        description={`Customer since ${fmtDate(customer.createdAt)}`}
        actions={
          can(admin, "customers.edit") && (
            <ActionModal label="Edit details" icon={<PencilSquareIcon />} slideOver title={`Edit ${customer.name}`} submitLabel="Save changes" action={saveCustomer.bind(null, customer.id)}>
              <CustomerFields customer={customer} />
            </ActionModal>
          )
        }
      />

      <div className="grid w-full grid-cols-1 gap-6 pb-16 xl:grid-cols-[340px_minmax(0,1fr)] xl:items-start">
        <aside className="space-y-6">
          <section className={cx(card, "p-5 text-center")}>
            <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-primary-600 text-xl font-bold text-white">{initials(customer.name || "?")}</div>
            <p className="mt-3 text-base font-semibold text-gray-900">{customer.name}</p>
            <p className="text-xs text-gray-500">
              {orders.length > 1 ? "Repeat customer" : orders.length === 1 ? "First-time customer" : "Signed up, no orders yet"}
              {!customer.isActive && (
                <>
                  {" · "}
                  <span className="font-semibold text-red-600">Blocked</span>
                </>
              )}
            </p>
            {phone.length === 10 && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href={`tel:+91${phone}`} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-gray-700 ring-1 ring-black/10 hover:bg-gray-50">
                  <PhoneIcon className="size-4" /> Call
                </a>
                <a href={`https://wa.me/91${phone}`} target="_blank" rel="noopener" className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70 hover:bg-emerald-100">
                  <ChatBubbleOvalLeftIcon className="size-4" /> WhatsApp
                </a>
              </div>
            )}
            <dl className="mt-5 space-y-3 border-t border-black/6 pt-4 text-left text-sm">
              <Detail label="Phone">{customer.phone ?? "—"}</Detail>
              <Detail label="Email"><span className="block truncate">{customer.email ?? "—"}</span></Detail>
              {customer.company && <Detail label="Company">{customer.company}</Detail>}
              {customer.gstin && <Detail label="GSTIN"><span className="font-mono">{customer.gstin}</span></Detail>}
              <Detail label="Joined">{fmtDate(customer.createdAt)}</Detail>
            </dl>
          </section>

          {customer.addresses.length > 0 && (
            <section className={card}>
              <div className="border-b border-black/6 px-5 py-4">
                <h3 className="text-sm font-semibold text-gray-900">Saved addresses</h3>
              </div>
              <ul className="divide-y divide-black/6">
                {customer.addresses.map((a) => (
                  <li key={a.id} className="flex gap-3 px-5 py-3">
                    <MapPinIcon className="mt-0.5 size-4 shrink-0 text-gray-400" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">
                        {a.label}
                        {a.isDefault && <span className="ml-2 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">Default</span>}
                      </p>
                      <p className="text-xs text-gray-500">{[a.line, a.city, a.state, a.pincode].filter(Boolean).join(", ")}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>

        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
            <StatTile size="sm" label="Orders" icon={ShoppingBagIcon} color="sky" value={orders.length} sub={orders[0] ? `Last ${ago(orders[0].createdAt)}` : "None yet"} />
            <StatTile size="sm" label="Total spent" icon={BanknotesIcon} color="teal" value={formatInr(spent)} sub="All orders except cancelled" />
            <StatTile size="sm" label="Average order" icon={ReceiptPercentIcon} color="indigo" value={live.length ? formatInr(spent / live.length) : "—"} sub={`${live.length} ${live.length === 1 ? "order" : "orders"}`} />
          </div>

          <section className={cx(card, "overflow-hidden")}>
            <div className="border-b border-black/6 px-5 py-4">
              <h3 className="text-base font-semibold text-gray-900">Order history</h3>
            </div>
            {orders.length ? (
              orders.map((o) => {
                const body = (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900">Order #{o.number}</p>
                      <p className="text-xs text-gray-500">
                        {fmtDateTime(o.createdAt)} · {o._count.items} {o._count.items === 1 ? "item" : "items"} · {DELIVERY_LABEL[o.deliveryMethod]}
                      </p>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-gray-900">{formatInr(o.total)}</span>
                    <span className="hidden w-36 text-right sm:block">
                      <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", PILL[o.status])}>{ORDER_STATUS[o.status].label}</span>
                    </span>
                  </>
                );
                const cls = "flex items-center gap-4 border-b border-black/5 px-5 py-3.5 transition-colors last:border-0";
                return canSeeOrders ? (
                  <Link key={o.id} href={`/admin/orders/${o.id}`} className={cx(cls, "hover:bg-gray-50/80")}>{body}</Link>
                ) : (
                  <div key={o.id} className={cls}>{body}</div>
                );
              })
            ) : (
              <div className="px-5 py-12 text-center">
                <ShoppingBagIcon className="mx-auto size-7 text-gray-300" />
                <p className="mt-2 text-sm text-gray-500">No orders yet.</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500">{label}</dt>
      <dd className="text-gray-900">{children}</dd>
    </div>
  );
}
