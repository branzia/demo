import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { BanknotesIcon, CheckBadgeIcon, EyeIcon, MegaphoneIcon, PaperAirplaneIcon, PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import type { WhatsAppCampaignStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { WA } from "@/modules/whatsapp/config";
import { deleteCampaign } from "@/modules/whatsapp/admin-actions";
import { CAMPAIGN_STATUS, deliveryRate, isEditable, isFinished, money, withTax } from "@/modules/whatsapp/labels";
import { ButtonLink, PageHeader, Table } from "@/components/ui";
import { StatRow } from "@/components/admin/stat-tile";
import { Tabs } from "@/components/admin/tabs";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { ActionModal } from "@/components/admin/action-modal";
import { ToneBadge } from "@/components/admin/whatsapp";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Broadcasts" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const sendTime = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const STATUSES = Object.keys(CAMPAIGN_STATUS) as WhatsAppCampaignStatus[];

export default async function BroadcastsPage({ searchParams }: PageProps<"/admin/whatsapp/broadcasts">) {
  const admin = await requireAdmin("whatsapp.view");
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? "";
  const tab = STATUSES.find((s) => s === one(sp.tab)) ?? "all";
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);
  const canEdit = can(admin, "whatsapp.edit");
  const canDelete = can(admin, "whatsapp.delete");

  const where: Prisma.WhatsAppCampaignWhereInput = { ...(tab !== "all" && { status: tab }), ...(q && { name: like(q) }) };
  const [rows, total, all, sendingCount, scheduledCount] = await Promise.all([
    db.whatsAppCampaign.findMany({ where, include: { template: { select: { name: true, language: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage }),
    db.whatsAppCampaign.count({ where }),
    db.whatsAppCampaign.findMany({ select: { sentCount: true, deliveredCount: true, readCount: true, failedCount: true, actualCost: true, taxPercent: true } }),
    db.whatsAppCampaign.count({ where: { status: "sending" } }),
    db.whatsAppCampaign.count({ where: { status: "scheduled" } }),
  ]);
  const accepted = all.reduce((t, c) => t + c.sentCount + c.deliveredCount + c.readCount, 0);
  const delivered = all.reduce((t, c) => t + c.deliveredCount + c.readCount, 0);
  const failed = all.reduce((t, c) => t + c.failedCount, 0);
  const readTotal = all.reduce((t, c) => t + c.readCount, 0);
  const spend = all.reduce((t, c) => t + Number(c.actualCost) * (1 + Number(c.taxPercent) / 100), 0);
  const rate = accepted + failed > 0 ? Math.round((delivered / (accepted + failed)) * 1000) / 10 : null;

  const link = (p: { page?: number; perPage?: number; tab?: string }) => {
    const params = new URLSearchParams();
    const t = p.tab ?? tab;
    if (t !== "all") params.set("tab", t);
    if (q) params.set("q", q);
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const s = params.toString();
    return `/admin/whatsapp/broadcasts${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Broadcasts", href: "/admin/whatsapp/broadcasts" }, { label: "List" }]}
        title="Broadcasts"
        description="Send approved WhatsApp templates to your opted-in customers."
        actions={canEdit && <ButtonLink href="/admin/whatsapp/broadcasts/new" icon={PlusIcon}>New broadcast</ButtonLink>}
      />
      <div className="space-y-6">
        <StatRow
          tiles={[
            { label: "Broadcasts", icon: MegaphoneIcon, color: "indigo", value: all.length.toLocaleString("en-IN"), sub: scheduledCount ? `${scheduledCount} scheduled` : "None scheduled" },
            { label: "Messages sent", icon: PaperAirplaneIcon, color: "sky", value: accepted.toLocaleString("en-IN"), sub: `${failed.toLocaleString("en-IN")} failed` },
            { label: "Delivery rate", icon: CheckBadgeIcon, color: "teal", value: rate !== null ? `${rate}%` : "—", progress: rate ?? 0, sub: `${readTotal.toLocaleString("en-IN")} read` },
            { label: "Spent (incl. tax)", icon: BanknotesIcon, color: "amber", value: money(spend, WA.currency), sub: "Delivered messages only" },
          ]}
        />
        <Tabs
          active={tab}
          tabs={[
            { key: "all", label: "All", href: link({ tab: "all" }) },
            ...STATUSES.map((s) => ({ key: s, label: CAMPAIGN_STATUS[s].label, href: link({ tab: s }), badge: s === "sending" ? sendingCount || null : null })),
          ]}
        />
        <Table
          toolbar={<TableSearch q={q} keep={{ tab: tab === "all" ? undefined : tab }} />}
          head={["Name", "Status", <span key="r" className="block text-center">Recipients</span>, <span key="d" className="block text-center">Delivered</span>, <span key="rd" className="block text-center">Read</span>, "Cost (incl. tax)", "Send time", ""]}
          empty={rows.length ? undefined : "No broadcasts yet"}
          emptyText="Send an approved template to your opted-in customers, now or at a time you pick."
          emptyIcon={PaperAirplaneIcon}
          footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
        >
          {rows.map((c) => {
            const r = deliveryRate(c);
            const finished = isFinished(c.status);
            const cost = c.startedAt ? withTax(finished ? Number(c.actualCost) : Math.max(Number(c.actualCost), Number(c.estimatedCost)), Number(c.taxPercent)) : null;
            return (
              <tr key={c.id} className="transition hover:bg-gray-50">
                <td className="max-w-72 whitespace-normal">
                  <Link href={`/admin/whatsapp/broadcasts/${c.id}`} className="font-semibold hover:text-primary-600">{c.name}</Link>
                  {c.template && <p className="text-gray-500">{c.template.name} ({c.template.language})</p>}
                </td>
                <td className="max-w-60 whitespace-normal">
                  <ToneBadge tone={CAMPAIGN_STATUS[c.status].tone}>{CAMPAIGN_STATUS[c.status].label}</ToneBadge>
                  {c.pausedReason && <p className="mt-1 text-xs text-gray-500">{c.pausedReason.length > 50 ? `${c.pausedReason.slice(0, 50)}…` : c.pausedReason}</p>}
                </td>
                <td className="text-center">{c.startedAt ? c.recipientsCount.toLocaleString("en-IN") : <span className="text-gray-400">—</span>}</td>
                <td className="text-center">{r !== null ? `${r}%` : <span className="text-gray-400">—</span>}</td>
                <td className="text-center">{c.readCount.toLocaleString("en-IN")}</td>
                <td>
                  {cost !== null ? (
                    <>
                      {money(cost, c.currency)}
                      {!finished && <p className="text-gray-500">estimate</p>}
                    </>
                  ) : (
                    <span className="text-gray-400">—</span>
                  )}
                </td>
                <td className="text-gray-600">{c.scheduledAt ? sendTime.format(c.scheduledAt) : <span className="text-gray-400">Not scheduled</span>}</td>
                <td>
                  <div className="flex items-center justify-end gap-1">
                    <Link href={`/admin/whatsapp/broadcasts/${c.id}`} title="View" aria-label={`View ${c.name}`} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                      <EyeIcon className="size-5" />
                    </Link>
                    {canEdit && !c.startedAt && isEditable(c.status) && (
                      <Link href={`/admin/whatsapp/broadcasts/${c.id}/edit`} title="Edit" aria-label={`Edit ${c.name}`} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                        <PencilSquareIcon className="size-5" />
                      </Link>
                    )}
                    {canDelete && (c.status === "draft" || finished) && (
                      <ActionModal label="Delete" iconOnly icon={<TrashIcon />} title={`Delete ${c.name}`} description="Are you sure you would like to do this?" submitLabel="Delete" submitVariant="danger" action={deleteCampaign.bind(null, c.id)} triggerClassName="hover:text-red-600" />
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
