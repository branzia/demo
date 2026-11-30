import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownTrayIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { Tabs } from "@/components/admin/tabs";
import { Badge, ButtonLink, PageHeader, Table } from "@/components/ui";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Newsletter subscribers" };

const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);
type StatusTab = "all" | "subscribed" | "unsubscribed";
type NewsletterSearchParams = {
  q?: string | string[];
  status?: string | string[];
  perPage?: string | string[];
  page?: string | string[];
};

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<NewsletterSearchParams> }) {
  await requireAdmin("website.view");
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? "";
  const statusValue = one(sp.status);
  const status: StatusTab = statusValue === "subscribed" || statusValue === "unsubscribed" ? statusValue : "all";
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 25;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.NewsletterSubscriberWhereInput = {
    ...(status === "all" ? {} : { status: status === "subscribed" ? "SUBSCRIBED" : "UNSUBSCRIBED" }),
    ...(q ? { email: like(q) } : {}),
  };

  const [subscribers, total, subscribed, unsubscribed] = await Promise.all([
    db.newsletterSubscriber.findMany({
      where,
      orderBy: [{ consentAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    db.newsletterSubscriber.count({ where }),
    db.newsletterSubscriber.count({ where: { status: "SUBSCRIBED" } }),
    db.newsletterSubscriber.count({ where: { status: "UNSUBSCRIBED" } }),
  ]);
  const all = subscribed + unsubscribed;

  const href = (next: { status?: StatusTab; q?: string; page?: number; perPage?: number }) => {
    const params = new URLSearchParams();
    const nextStatus = next.status ?? status;
    if (nextStatus !== "all") params.set("status", nextStatus);
    const nextQuery = next.q ?? q;
    if (nextQuery) params.set("q", nextQuery);
    const nextPerPage = next.perPage ?? perPage;
    if (nextPerPage !== 25) params.set("perPage", String(nextPerPage));
    const nextPage = next.page ?? 1;
    if (nextPage > 1) params.set("page", String(nextPage));
    const query = params.toString();
    return `/admin/newsletter${query ? `?${query}` : ""}`;
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Newsletter", href: "/admin/newsletter" }, { label: "Subscribers" }]}
        title="Newsletter subscribers"
        description="A consent-based list of people who asked to hear about new arrivals and offers."
        actions={<ButtonLink href="/admin/newsletter/export" icon={ArrowDownTrayIcon}>Export subscribed CSV</ButtonLink>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: "All records", value: all },
          { label: "Subscribed", value: subscribed },
          { label: "Unsubscribed", value: unsubscribed },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-950/5">
            <p className="text-sm font-medium text-gray-500">{stat.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-gray-950">{stat.value.toLocaleString("en-IN")}</p>
          </div>
        ))}
      </div>
      <div className="space-y-5">
        <Tabs
          active={status}
          tabs={[
            { key: "all", label: "All", href: href({ status: "all" }), badge: all || null },
            { key: "subscribed", label: "Subscribed", href: href({ status: "subscribed" }), badge: subscribed || null },
            { key: "unsubscribed", label: "Unsubscribed", href: href({ status: "unsubscribed" }), badge: unsubscribed || null },
          ]}
        />
        <Table
          toolbar={<TableSearch q={q} keep={{ status: status === "all" ? undefined : status }} placeholder="Search email" />}
          head={["Email", "Status", "Consent captured", "Last updated", "Source"]}
          empty={subscribers.length ? undefined : "No newsletter records"}
          emptyText="Newsletter signups will appear here after a visitor submits the footer form."
          emptyIcon={EnvelopeIcon}
          footer={<TablePagination page={page} perPage={perPage} total={total} href={href} />}
        >
          {subscribers.map((subscriber) => (
            <tr key={subscriber.id} className="transition hover:bg-gray-50">
              <td className="font-semibold text-gray-950">{subscriber.email}</td>
              <td>
                <Badge tone={subscriber.status === "SUBSCRIBED" ? "green" : "gray"}>
                  {subscriber.status === "SUBSCRIBED" ? "Subscribed" : "Unsubscribed"}
                </Badge>
              </td>
              <td className="text-gray-600">{dateTime.format(subscriber.consentAt)}</td>
              <td className="text-gray-600">{dateTime.format(subscriber.updatedAt)}</td>
              <td className="text-gray-600">
                {subscriber.source === "website_footer" ? "Footer form" : subscriber.source === "demo_seed" ? "Demo record" : subscriber.source}
              </td>
            </tr>
          ))}
        </Table>
        <div className="text-sm text-gray-500">
          Only subscribed records are included in the export.{" "}
          <Link href="/policy/privacy" className="font-medium text-primary-600 hover:underline">Review the privacy policy</Link>
        </div>
      </div>
    </>
  );
}
