import type { Metadata } from "next";
import Link from "next/link";
import { ArrowPathIcon, BanknotesIcon, BuildingOfficeIcon, ChatBubbleLeftEllipsisIcon, EyeIcon, UsersIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { formatInr } from "@/modules/catalog/pricing";
import { dashboardSummary } from "@/modules/insights/shop-insights";
import { StatRow } from "@/components/admin/stat-tile";
import { Tabs } from "@/components/admin/tabs";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { cx, PageHeader, Table } from "@/components/ui";

export const metadata: Metadata = { title: "Customers" };

const monthYear = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

const TABS: Record<string, { label: string; where: Prisma.CustomerWhereInput }> = {
  all: { label: "All", where: {} },
  repeat: { label: "Repeat", where: {} }, // filled below: needs a count, so it's resolved with ids
  business: { label: "Businesses", where: { AND: [{ company: { not: null } }, { company: { not: "" } }] } },
  blocked: { label: "Blocked", where: { isActive: false } },
};

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requireAdmin("customers.view");
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? "";
  const tab = one(sp.tab) && one(sp.tab)! in TABS ? one(sp.tab)! : "all";
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);

  // Customers with more than one order (MySQL can't filter on a relation count directly in Prisma).
  const repeatRows = await db.order.groupBy({ by: ["customerId"], where: { customerId: { not: null } }, _count: true, having: { customerId: { _count: { gt: 1 } } } });
  const repeatIds = repeatRows.map((r) => r.customerId!);

  const where: Prisma.CustomerWhereInput = {
    AND: [
      tab === "repeat" ? { id: { in: repeatIds } } : TABS[tab].where,
      q ? { OR: [{ name: { contains: q } }, { phone: { contains: q } }, { email: { contains: q } }, { company: { contains: q } }] } : {},
    ],
  };

  const [customers, total, summary, businesses, spentAll, blocked] = await Promise.all([
    db.customer.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage, include: { _count: { select: { orders: true } } } }),
    db.customer.count({ where }),
    dashboardSummary(),
    db.customer.count({ where: TABS.business.where }),
    db.order.aggregate({ where: { customerId: { not: null }, status: { not: "cancelled" } }, _sum: { total: true } }),
    db.customer.count({ where: { isActive: false } }),
  ]);
  const spentRows = customers.length
    ? await db.order.groupBy({ by: ["customerId"], where: { customerId: { in: customers.map((c) => c.id) }, status: { not: "cancelled" } }, _sum: { total: true } })
    : [];
  const spent = new Map(spentRows.map((r) => [r.customerId, Number(r._sum.total ?? 0)]));
  const totalCustomers = summary.customers;

  const link = (p: { page?: number; perPage?: number; tab?: string }) => {
    const params = new URLSearchParams();
    const t = p.tab ?? tab;
    if (t !== "all") params.set("tab", t);
    if (q) params.set("q", q);
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const str = params.toString();
    return `/admin/customers${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Customers", href: "/admin/customers" }, { label: "List" }]} title="Customers" description="People who signed in or ordered from the website." />
      <div className="space-y-6">
        <StatRow
          tiles={[
            { label: "Customers", icon: UsersIcon, color: "indigo", value: totalCustomers.toLocaleString("en-IN"), sub: `+${summary.newCustomersMonth} this month` },
            {
              label: "Repeat customers",
              icon: ArrowPathIcon,
              color: "teal",
              value: repeatIds.length,
              sub: totalCustomers > 0 ? `${Math.round((repeatIds.length / totalCustomers) * 100)}% came back` : "Ordered more than once",
            },
            { label: "Businesses", icon: BuildingOfficeIcon, color: "sky", value: businesses, sub: "Gave a company name" },
            { label: "Spent by customers", icon: BanknotesIcon, color: "amber", value: formatInr(spentAll._sum.total ?? 0), sub: "All orders except cancelled" },
          ]}
        />
        <Tabs
          active={tab}
          tabs={Object.entries(TABS).map(([key, t]) => ({ key, label: t.label, href: link({ tab: key }), badge: key === "blocked" ? blocked || null : null }))}
        />
        <Table
          toolbar={<TableSearch q={q} keep={{ tab: tab === "all" ? undefined : tab }} />}
          head={["Name", "Phone", <span key="o" className="block text-center">Orders</span>, "Spent", "Since", "Status", ""]}
          empty={customers.length ? undefined : "No customers yet"}
          emptyText="Customers appear here when they sign up or place an order on the website."
          emptyIcon={UsersIcon}
          footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
        >
          {customers.map((c) => {
            const digits = (c.phone ?? "").replace(/\D/g, "").slice(-10);
            return (
              <tr key={c.id} className="transition hover:bg-gray-50">
                <td>
                  <Link href={`/admin/customers/${c.id}`} className="font-semibold hover:text-primary-600">{c.name}</Link>
                  <p className="text-gray-500">{c.company || c.email || ""}</p>
                </td>
                <td className="text-gray-700">{c.phone ?? "—"}</td>
                <td className="text-center">
                  <span className={cx("inline-flex min-w-6 justify-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset", c._count.orders > 1 ? "bg-primary-50 text-primary-700 ring-primary-600/20" : "bg-gray-50 text-gray-600 ring-gray-600/10")}>
                    {c._count.orders}
                  </span>
                </td>
                <td className="tabular-nums">{formatInr(spent.get(c.id) ?? 0)}</td>
                <td className="text-gray-600">{monthYear.format(c.createdAt)}</td>
                <td>
                  <span className={cx("inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset", c.isActive ? "bg-green-50 text-green-700 ring-green-600/20" : "bg-red-50 text-red-700 ring-red-600/10")}>
                    {c.isActive ? "Active" : "Blocked"}
                  </span>
                </td>
                <td>
                  <div className="flex items-center justify-end gap-1">
                    {digits.length === 10 && (
                      <a href={`https://wa.me/91${digits}`} target="_blank" rel="noopener" title="WhatsApp" aria-label="WhatsApp" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                        <ChatBubbleLeftEllipsisIcon className="size-5" />
                      </a>
                    )}
                    <Link href={`/admin/customers/${c.id}`} title="View" aria-label={`View ${c.name}`} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                      <EyeIcon className="size-5" />
                    </Link>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      </div>
    </>
  );
}
