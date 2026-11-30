import "server-only";
import { db } from "@/lib/db";
import type { WhatsAppCampaign } from "@/generated/prisma/client";
import { audienceOf, summary } from "@/modules/whatsapp/campaigns";
import { CONTACT_FIELDS, headline } from "@/modules/whatsapp/labels";
import { formatPhone } from "@/modules/whatsapp/phone";
import type { Variables } from "@/modules/whatsapp/render";
import type { CampaignInitial } from "./campaign-form";

/** Everything the new / edit broadcast form needs. */
export async function campaignFormData(c: WhatsAppCampaign | null) {
  const audience = c ? audienceOf(c) : { groupIds: [], contactIds: [] };
  const [templates, groups, customRows, picked, initialSummary] = await Promise.all([
    db.whatsAppTemplate.findMany({ where: { status: "APPROVED" }, orderBy: { name: "asc" }, select: { id: true, name: true, language: true, category: true, components: true, parameterFormat: true } }),
    db.whatsAppGroup.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { contacts: true } } } }),
    db.whatsAppContact.findMany({ where: { customFields: { not: undefined } }, orderBy: { id: "desc" }, take: 500, select: { customFields: true } }),
    audience.contactIds.length ? db.whatsAppContact.findMany({ where: { id: { in: audience.contactIds } } }) : Promise.resolve([]),
    summary({ id: c?.id ?? 0, templateId: c?.templateId ?? null, audience }),
  ]);
  const customKeys = [...new Set(customRows.flatMap((r) => Object.keys((r.customFields ?? {}) as object)))].sort();
  const fieldOptions = { ...CONTACT_FIELDS, ...Object.fromEntries(customKeys.map((k) => [`field:${k}`, headline(k)])) };
  const initial: CampaignInitial = {
    id: c?.id ?? null,
    name: c?.name ?? "",
    templateId: c?.templateId ?? null,
    variables: ((c?.variables ?? {}) as Variables) ?? {},
    groupIds: audience.groupIds,
    contacts: picked.map((x) => ({ id: x.id, label: `${x.name || x.phoneE164} · ${formatPhone(x.phoneE164)}` })),
    headerMediaPath: c?.headerMediaPath ?? null,
  };
  return { initial, templates, groups: groups.map((g) => ({ id: g.id, name: g.name, count: g._count.contacts })), fieldOptions, initialSummary };
}
