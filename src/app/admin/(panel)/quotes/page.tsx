import type { Metadata } from "next";
import { CalendarIcon, ChatBubbleLeftEllipsisIcon, ChatBubbleLeftRightIcon, DocumentTextIcon, InboxArrowDownIcon, PencilSquareIcon, TrashIcon, TrophyIcon } from "@heroicons/react/24/outline";
import { PlusIcon } from "@heroicons/react/20/solid";
import type { Prisma } from "@/generated/prisma/client";
import type { QuoteStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { formatInr } from "@/modules/catalog/pricing";
import { quoteCounts } from "@/modules/insights/shop-insights";
import { QUOTE_STATUS } from "@/modules/orders/status";
import { deleteQuote, saveQuote } from "@/modules/quotes/admin-actions";
import { ago } from "@/components/admin/time";
import { StatRow } from "@/components/admin/stat-tile";
import { Tabs } from "@/components/admin/tabs";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { FilterMenu } from "@/components/admin/filter-menu";
import { ActionModal } from "@/components/admin/action-modal";
import { cx, Field, PageHeader, Select, Table } from "@/components/ui";
import { QUOTE_SOURCES, QuoteFields } from "./quote-fields";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Quote Requests" };

const STATUSES = Object.keys(QUOTE_STATUS) as QuoteStatus[];
const BADGE: Record<QuoteStatus, string> = {
  new: "bg-red-50 text-red-700 ring-red-600/10",
  contacted: "bg-amber-50 text-amber-700 ring-amber-600/20",
  quoted: "bg-sky-50 text-sky-700 ring-sky-600/20",
  won: "bg-green-50 text-green-700 ring-green-600/20",
  lost: "bg-gray-50 text-gray-600 ring-gray-600/10",
};
const SOURCE_BADGE: Record<string, string> = {
  instagram: "bg-red-50 text-red-700 ring-red-600/10",
  facebook: "bg-sky-50 text-sky-700 ring-sky-600/20",
};
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function QuotesPage({ searchParams }: PageProps<"/admin/quotes">) {
  const admin = await requireAdmin("quotes.view");
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? "";
  const tab = STATUSES.includes(one(sp.tab) as QuoteStatus) ? (one(sp.tab) as QuoteStatus) : "all";
  const source = one(sp.source) && one(sp.source)! in QUOTE_SOURCES ? one(sp.source)! : undefined;
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);

  const where: Prisma.QuoteRequestWhereInput = {
    ...(tab !== "all" && { status: tab }),
    ...(source && { source }),
    ...(q && { OR: [{ name: like(q) }, { phone: like(q) }, { subject: like(q) }] }),
  };

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [quotes, total, counts, wonValue, month, categories, products, s] = await Promise.all([
    db.quoteRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      include: { category: { select: { name: true } }, product: { select: { name: true } } },
    }),
    db.quoteRequest.count({ where }),
    quoteCounts(),
    db.quoteRequest.aggregate({ where: { status: "won" }, _sum: { quotedAmount: true } }),
    db.quoteRequest.count({ where: { createdAt: { gte: monthStart } } }),
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    getSettings(),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x.count])) as Record<QuoteStatus, number>;
  const open = c.new + c.contacted + c.quoted;
  const decided = c.won + c.lost;
  const canEdit = can(admin, "quotes.edit");
  const canDelete = can(admin, "quotes.delete");

  const link = (p: { page?: number; perPage?: number; tab?: string; noFilters?: boolean }) => {
    const params = new URLSearchParams();
    const t = p.tab ?? tab;
    if (t !== "all") params.set("tab", t);
    if (q) params.set("q", q);
    if (source && !p.noFilters) params.set("source", source);
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const str = params.toString();
    return `/admin/quotes${str ? `?${str}` : ""}`;
  };
  const title = (x: (typeof quotes)[number]) => x.subject || x.product?.name || x.category?.name || "General enquiry";

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Quote Requests", href: "/admin/quotes" }, { label: "List" }]}
        title="Quote Requests"
        description="Price requests from the website, Instagram and Facebook."
        actions={
          canEdit && (
            <ActionModal label="Add enquiry" icon={<PlusIcon />} variant="primary" slideOver title="Add enquiry" submitLabel="Create" action={saveQuote.bind(null, null)}>
              <QuoteFields categories={categories} products={products} idPrefix="new" />
            </ActionModal>
          )
        }
      />
      <div className="space-y-6">
        <StatRow
          tiles={[
            { label: "New enquiries", icon: InboxArrowDownIcon, color: "amber", value: c.new, sub: c.new > 0 ? "Reply to these first" : "All caught up", pulse: c.new > 0 },
            { label: "Open", icon: ChatBubbleLeftRightIcon, color: "sky", value: open, sub: `${c.quoted} quoted, waiting for a reply` },
            {
              label: "Won",
              icon: TrophyIcon,
              color: "teal",
              value: c.won,
              sub: decided > 0 ? `${Math.round((c.won / decided) * 100)}% of decided · ${formatInr(wonValue._sum.quotedAmount ?? 0)}` : "No decisions yet",
            },
            { label: "This month", icon: CalendarIcon, color: "indigo", value: month, sub: "Enquiries received" },
          ]}
        />
        <Tabs
          active={tab}
          tabs={[
            { key: "all", label: "All", href: link({ tab: "all" }) },
            ...STATUSES.map((st) => ({ key: st, label: QUOTE_STATUS[st].label, href: link({ tab: st }), badge: st === "new" ? c.new || null : null, badgeTone: "red" as const })),
          ]}
        />
        <Table
          toolbar={
            <>
              <TableSearch q={q} keep={{ tab: tab === "all" ? undefined : tab, source }} />
              <FilterMenu active={source ? 1 : 0} keep={{ tab: tab === "all" ? undefined : tab, q: q || undefined }} resetHref={link({ noFilters: true })}>
                <Field label="Source" htmlFor="f-source">
                  <Select id="f-source" name="source" defaultValue={source ?? ""}>
                    <option value="">All</option>
                    {Object.entries(QUOTE_SOURCES).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </Select>
                </Field>
              </FilterMenu>
            </>
          }
          head={["Name", "Wants", "Details", "Needed by", "Source", "Status", "Quoted amount", "Received", ""]}
          empty={quotes.length ? undefined : "No quote requests"}
          emptyText="Enquiries from the website, Instagram and Facebook land here. Add phone or walk-in enquiries with “Add enquiry”."
          emptyIcon={DocumentTextIcon}
          footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
        >
          {quotes.map((x) => {
            const digits = (x.phone ?? "").replace(/\D/g, "").slice(-10);
            const wa = `https://wa.me/91${digits}?text=${encodeURIComponent(`Hello ${x.name}, thank you for your enquiry about ${title(x)} at ${s.store_name}. `)}`;
            return (
              <tr key={x.id} className="transition hover:bg-gray-50">
                <td>
                  <span className="font-semibold">{x.name}</span>
                  <p className="text-gray-500">{x.phone ?? x.email ?? "—"}</p>
                </td>
                <td className="max-w-56 whitespace-normal">
                  {title(x)}
                  {x.quantity && <p className="text-gray-500">{x.quantity}</p>}
                </td>
                <td className="max-w-64 whitespace-normal text-gray-600">{x.details ? (x.details.length > 60 ? `${x.details.slice(0, 60)}…` : x.details) : "—"}</td>
                <td className="text-gray-600">{x.neededBy ? dayMonth.format(x.neededBy) : "—"}</td>
                <td>
                  <span className={cx("inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset", SOURCE_BADGE[x.source] ?? "bg-gray-50 text-gray-600 ring-gray-600/10")}>
                    {QUOTE_SOURCES[x.source as keyof typeof QUOTE_SOURCES] ?? x.source}
                  </span>
                </td>
                <td>
                  <span className={cx("inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset", BADGE[x.status])}>{QUOTE_STATUS[x.status].label}</span>
                </td>
                <td className="tabular-nums">{x.quotedAmount ? formatInr(x.quotedAmount) : <span className="text-gray-400">—</span>}</td>
                <td className="text-gray-600">{ago(x.createdAt)}</td>
                <td>
                  <div className="flex items-center justify-end gap-1">
                    {digits.length === 10 && (
                      <a href={wa} target="_blank" rel="noopener" title="WhatsApp" aria-label="WhatsApp" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                        <ChatBubbleLeftEllipsisIcon className="size-5" />
                      </a>
                    )}
                    {canEdit && (
                      <ActionModal label="Edit" iconOnly icon={<PencilSquareIcon />} slideOver title={`Edit ${x.name}`} submitLabel="Save changes" action={saveQuote.bind(null, x.id)}>
                        <QuoteFields quote={x} categories={categories} products={products} idPrefix={`q${x.id}`} />
                      </ActionModal>
                    )}
                    {canDelete && (
                      <ActionModal
                        label="Delete"
                        iconOnly
                        icon={<TrashIcon />}
                        triggerClassName="hover:text-red-600!"
                        title={`Delete ${x.name}'s enquiry`}
                        description="Are you sure you would like to do this?"
                        submitLabel="Delete"
                        submitVariant="danger"
                        action={deleteQuote.bind(null, x.id)}
                      />
                    )}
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
