import "server-only";
import { db } from "@/lib/db";
import type { WhatsAppAccount, WhatsAppTemplate } from "@/generated/prisma/client";
import { waApi } from "./api";
import { accountToken, logActivity } from "./account";
import { categoryLabel, templateStatusLabel } from "./labels";
import { pauseCampaign } from "./campaigns";

type Json = Record<string, unknown>;

/** Pull every template from Meta. Templates gone from Meta are marked DELETED. Returns how many Meta has. */
export async function syncTemplates(account: WhatsAppAccount): Promise<number> {
  const rows = await waApi.templates(account.wabaId, accountToken(account));
  if (!rows.length && accountToken(account) === "demo-token") return db.whatsAppTemplate.count({ where: { status: { not: "DELETED" } } });
  const seen: number[] = [];
  for (const row of rows) {
    // name + language is unique: a template deleted and re-created in Meta gets a new id
    const existing =
      (await db.whatsAppTemplate.findUnique({ where: { metaTemplateId: String(row.id) } })) ??
      (await db.whatsAppTemplate.findUnique({ where: { name_language: { name: String(row.name), language: String(row.language) } } }));
    const quality = row.quality_score as Json | undefined;
    const data = {
      metaTemplateId: String(row.id),
      name: String(row.name),
      language: String(row.language),
      category: String(row.category ?? "MARKETING").toUpperCase(),
      status: String(row.status ?? "PENDING").toUpperCase(),
      parameterFormat: String(row.parameter_format ?? "POSITIONAL").toUpperCase(),
      qualityScore: (quality?.score as string) ?? null,
      rejectedReason: row.rejected_reason && row.rejected_reason !== "NONE" ? String(row.rejected_reason) : null,
      components: (row.components as object[]) ?? [],
      lastSyncedAt: new Date(),
    };
    const saved = existing ? await db.whatsAppTemplate.update({ where: { id: existing.id }, data }) : await db.whatsAppTemplate.create({ data });
    seen.push(saved.id);
    await afterStatusChange(saved, existing?.status ?? null);
  }
  for (const t of await db.whatsAppTemplate.findMany({ where: { id: { notIn: seen.length ? seen : [0] }, status: { not: "DELETED" } } })) {
    const updated = await db.whatsAppTemplate.update({ where: { id: t.id }, data: { status: "DELETED" } });
    await afterStatusChange(updated, t.status);
  }
  return rows.length;
}

async function findTemplate(value: Json) {
  const id = String(value.message_template_id ?? "");
  if (id) {
    const t = await db.whatsAppTemplate.findUnique({ where: { metaTemplateId: id } });
    if (t) return t;
  }
  if (value.message_template_name && value.message_template_language) {
    return db.whatsAppTemplate.findUnique({ where: { name_language: { name: String(value.message_template_name), language: String(value.message_template_language) } } });
  }
  return null;
}

/** webhook field message_template_status_update */
export async function applyTemplateStatus(value: Json) {
  const t = await findTemplate(value);
  if (!t) return;
  const event = String(value.event ?? "").toUpperCase();
  const reason = String(value.reason ?? "NONE");
  const updated = await db.whatsAppTemplate.update({
    where: { id: t.id },
    data: { status: event || t.status, rejectedReason: ["REJECTED", "DISABLED", "PAUSED"].includes(event) && reason !== "NONE" ? reason : null },
  });
  await afterStatusChange(updated, t.status);
}

/** webhook field template_category_update */
export async function applyTemplateCategory(value: Json) {
  const t = await findTemplate(value);
  const next = String(value.new_category ?? "").toUpperCase();
  if (!t || !next || next === t.category) return;
  await logActivity("template_category", `Template “${t.name}” moved from ${categoryLabel(t.category)} to ${categoryLabel(next)} by WhatsApp`);
  await db.whatsAppTemplate.update({ where: { id: t.id }, data: { category: next } });
}

/** webhook field message_template_quality_update */
export async function applyTemplateQuality(value: Json) {
  const t = await findTemplate(value);
  if (t) await db.whatsAppTemplate.update({ where: { id: t.id }, data: { qualityScore: (value.new_quality_score as string) ?? null } });
}

/** Log the change; a template that stops being approved pauses the broadcasts using it. */
async function afterStatusChange(t: WhatsAppTemplate, previous: string | null) {
  if (previous === null || previous === t.status) return;
  await logActivity("template_status", `Template “${t.name}” is now ${templateStatusLabel(t.status)}`, {
    properties: { template: t.name, from: previous, to: t.status, reason: t.rejectedReason },
  });
  if (t.status === "APPROVED") return;
  for (const c of await db.whatsAppCampaign.findMany({ where: { templateId: t.id, status: { in: ["scheduled", "sending"] } } })) {
    await pauseCampaign(c.id, `The template is now “${templateStatusLabel(t.status)}” in WhatsApp`);
  }
}
