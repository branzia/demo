import type { Metadata } from "next";
import { ArrowPathIcon } from "@heroicons/react/20/solid";
import { DocumentTextIcon, EyeIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { syncTemplatesNow } from "@/modules/whatsapp/admin-actions";
import { categoryLabel, categoryTone, headline, templateStatusLabel, templateStatusTone, TEMPLATE_CATEGORIES } from "@/modules/whatsapp/labels";
import { component, preview } from "@/modules/whatsapp/render";
import { Badge, Field, PageHeader, Select, Table } from "@/components/ui";
import { TableSearch } from "@/components/admin/list-toolbar";
import { FilterMenu } from "@/components/admin/filter-menu";
import { InfoModal } from "@/components/admin/info-modal";
import { ActButton } from "@/components/admin/social-client";
import { MessagePreview, ToneBadge } from "@/components/admin/whatsapp";
import { ago } from "@/components/admin/time";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Templates" };

const STATUS_FILTER: Record<string, string> = { APPROVED: "Approved", PENDING: "In review", REJECTED: "Rejected", PAUSED: "Paused", DISABLED: "Disabled" };
const QUALITY: Record<string, { label: string; tone: "green" | "amber" | "red" }> = { GREEN: { label: "High", tone: "green" }, YELLOW: { label: "Medium", tone: "amber" }, RED: { label: "Low", tone: "red" } };

export default async function TemplatesPage({ searchParams }: PageProps<"/admin/whatsapp/templates">) {
  const admin = await requireAdmin("whatsapp.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" && sp.status in STATUS_FILTER ? sp.status : "";
  const category = typeof sp.category === "string" && sp.category in TEMPLATE_CATEGORIES ? sp.category : "";
  const where: Prisma.WhatsAppTemplateWhereInput = { ...(q && { name: like(q) }), ...(status && { status }), ...(category && { category }) };
  const templates = await db.whatsAppTemplate.findMany({ where, orderBy: { name: "asc" } });

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Templates", href: "/admin/whatsapp/templates" }, { label: "List" }]}
        title="Templates"
        description="Approved message templates from WhatsApp. New templates are created in WhatsApp Manager."
        actions={
          can(admin, "whatsapp.edit") && (
            <ActButton action={syncTemplatesNow} pendingText="Syncing…" className="inline-flex items-center gap-1.5 rounded-lg bg-primary-400 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-500">
              <ArrowPathIcon className="size-5" /> Sync templates
            </ActButton>
          )
        }
      />
      <Table
        toolbar={
          <>
            <TableSearch q={q} keep={{ status: status || undefined, category: category || undefined }} />
            <FilterMenu active={(status ? 1 : 0) + (category ? 1 : 0)} keep={{ q: q || undefined }} resetHref="/admin/whatsapp/templates">
              <Field label="Status" htmlFor="f-status">
                <Select id="f-status" name="status" defaultValue={status}>
                  <option value="">All</option>
                  {Object.entries(STATUS_FILTER).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Category" htmlFor="f-category">
                <Select id="f-category" name="category" defaultValue={category}>
                  <option value="">All</option>
                  {Object.entries(TEMPLATE_CATEGORIES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
            </FilterMenu>
          </>
        }
        head={["Name", "Language", "Category", "Status", "Quality", "Synced", ""]}
        empty={templates.length ? undefined : "No templates yet"}
        emptyText="Create message templates in WhatsApp Manager. Once WhatsApp approves them, press “Sync templates”."
        emptyIcon={DocumentTextIcon}
      >
        {templates.map((t) => {
          const body = String(component(t, "BODY")?.text ?? "");
          const quality = t.qualityScore ? QUALITY[t.qualityScore] : null;
          return (
            <tr key={t.id} className="transition hover:bg-gray-50">
              <td className="max-w-96 whitespace-normal">
                <span className="font-semibold">{t.name}</span>
                <p className="text-gray-500">{body.length > 80 ? `${body.slice(0, 80)}…` : body}</p>
              </td>
              <td>
                <Badge>{t.language}</Badge>
              </td>
              <td>
                <ToneBadge tone={categoryTone(t.category)}>{categoryLabel(t.category)}</ToneBadge>
              </td>
              <td className="max-w-60 whitespace-normal">
                <ToneBadge tone={templateStatusTone(t.status)}>{templateStatusLabel(t.status)}</ToneBadge>
                {t.rejectedReason && <p className="mt-1 text-xs text-gray-500">Reason: {headline(t.rejectedReason.toLowerCase())}</p>}
              </td>
              <td>{quality ? <ToneBadge tone={quality.tone}>{quality.label}</ToneBadge> : <ToneBadge tone="gray">Not rated</ToneBadge>}</td>
              <td className="text-gray-600">{t.lastSyncedAt ? ago(t.lastSyncedAt) : "—"}</td>
              <td>
                <div className="flex justify-end">
                  <InfoModal label="Preview" icon={<EyeIcon />} title={t.name}>
                    <MessagePreview preview={preview(t, {})} />
                  </InfoModal>
                </div>
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
