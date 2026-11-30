import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardDocumentListIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { Field, PageHeader, Select, Table } from "@/components/ui";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { FilterMenu } from "@/components/admin/filter-menu";
import { ago } from "@/components/admin/time";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Activity" };

const TYPES: Record<string, string> = { campaign: "Broadcasts", contact: "Contacts & permission", template: "Templates", account: "WhatsApp account" };
const when = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

export default async function ActivityPage({ searchParams }: PageProps<"/admin/whatsapp/activity">) {
  await requireAdmin("whatsapp.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const type = typeof sp.type === "string" && sp.type in TYPES ? sp.type : "";
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 25;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.WhatsAppActivityLogWhereInput = { ...(q && { description: like(q) }), ...(type && { event: { startsWith: type } }) };
  const [rows, total] = await Promise.all([
    db.whatsAppActivityLog.findMany({ where, include: { admin: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage }),
    db.whatsAppActivityLog.count({ where }),
  ]);
  const link = (p: { page?: number; perPage?: number }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    const pp = p.perPage ?? perPage;
    if (pp !== 25) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const s = params.toString();
    return `/admin/whatsapp/activity${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Activity", href: "/admin/whatsapp/activity" }, { label: "List" }]} title="Activity" />
      <Table
        toolbar={
          <>
            <TableSearch q={q} keep={{ type: type || undefined }} />
            <FilterMenu active={type ? 1 : 0} keep={{ q: q || undefined }} resetHref="/admin/whatsapp/activity">
              <Field label="Type" htmlFor="f-type">
                <Select id="f-type" name="type" defaultValue={type}>
                  <option value="">All</option>
                  {Object.entries(TYPES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
            </FilterMenu>
          </>
        }
        head={["When", "What happened", "By"]}
        empty={rows.length ? undefined : "Nothing yet"}
        emptyText="Broadcasts, imports and permission changes are recorded here."
        emptyIcon={ClipboardDocumentListIcon}
        footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
      >
        {rows.map((l) => (
          <tr key={l.id} className="transition hover:bg-gray-50">
            <td>
              {when.format(l.createdAt)}
              <p className="text-gray-500">{ago(l.createdAt)}</p>
            </td>
            <td className="whitespace-normal">
              {l.campaignId ? (
                <Link href={`/admin/whatsapp/broadcasts/${l.campaignId}`} className="hover:text-primary-600">
                  {l.description}
                </Link>
              ) : (
                l.description
              )}
            </td>
            <td className="text-gray-600">{l.admin?.name ?? <span className="text-gray-400">Automatic</span>}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
