"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { deleteUpload, isFile, saveUpload, UploadError, IMAGE_TYPES } from "@/lib/storage";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { currentAccount, logActivity, refreshAccount, syncSpend } from "./account";
import { WhatsAppApiError } from "./api";
import { syncTemplates } from "./templates";
import { cancelCampaign, duplicateCampaign, launch, summary, optInContact, optOutContact, pauseCampaign, problems, resumeCampaign, runCampaign } from "./campaigns";
import { importCsv, importCustomers, importSummary, type ImportOptions } from "./importer";
import { normalizePhone, formatPhone } from "./phone";
import { CONSENT, isEditable, isFinished } from "./labels";
import { mediaKind } from "./render";
import { like } from "@/lib/search";

const refresh = () => revalidatePath("/admin/whatsapp", "layout");
const ids = (form: FormData, name = "ids") => form.getAll(name).map(Number).filter((n) => Number.isInteger(n) && n > 0);

// ───────────────────────── Account & templates ─────────────────────────

export async function syncNow(): Promise<FormState> {
  await requireAdmin("whatsapp.edit");
  const account = await currentAccount();
  if (!account) return { error: "WhatsApp isn’t connected." };
  let ok = await refreshAccount(account);
  await syncSpend(account);
  let n = 0;
  try {
    n = await syncTemplates(account);
  } catch {
    ok = false;
  }
  refresh();
  return ok ? { ok: `Synced: ${n} templates` } : { error: "Sync finished with a problem. Please try again in a few minutes." };
}

export async function syncTemplatesNow(): Promise<FormState> {
  await requireAdmin("whatsapp.edit");
  const account = await currentAccount();
  if (!account) return { error: "WhatsApp isn’t connected yet." };
  try {
    const n = await syncTemplates(account);
    refresh();
    return { ok: `Synced ${n} templates` };
  } catch (e) {
    return { error: `Couldn’t sync templates: ${e instanceof WhatsAppApiError ? e.friendly : "please try again"}` };
  }
}

// ───────────────────────── Broadcasts ─────────────────────────

const VarSchema = z.object({ source: z.enum(["text", "field"]).catch("text"), value: z.string().max(500).default(""), fallback: z.string().max(100).default("") });
const CampaignSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  templateId: z.coerce.number().int().positive({ message: "Choose a template" }),
  variables: z.record(z.string().max(40), VarSchema).default({}),
  groupIds: z.array(z.coerce.number().int().positive()).max(200).default([]),
  contactIds: z.array(z.coerce.number().int().positive()).max(5000).default([]),
  removeMedia: z.boolean().default(false),
});

const MEDIA_TYPES: Record<string, Record<string, string>> = {
  image: { "image/jpeg": IMAGE_TYPES["image/jpeg"], "image/png": IMAGE_TYPES["image/png"] },
  video: { "video/mp4": "mp4", "video/3gpp": "3gp" },
  document: { "application/pdf": "pdf" },
};

export async function saveCampaign(id: number | null, _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("payload") ?? "{}"));
  } catch {
    return { error: "Something went wrong. Reload the page and try again." };
  }
  const parsed = CampaignSchema.safeParse(raw);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };
  const d = parsed.data;

  const existing = id ? await db.whatsAppCampaign.findUnique({ where: { id } }) : null;
  if (id && !existing) return { error: "Broadcast not found." };
  if (existing && (existing.startedAt || !isEditable(existing.status))) return { error: "This broadcast has started and can’t be edited." };
  const template = await db.whatsAppTemplate.findFirst({ where: { id: d.templateId, status: "APPROVED" } });
  if (!template) return { errors: { templateId: ["Choose an approved template"] } };

  // keep only the template's own slots
  const variables = Object.fromEntries(
    Object.entries(d.variables).map(([k, v]) => [k, v.source === "field" ? { source: "field", value: v.value, ...(v.fallback && { fallback: v.fallback }) } : { source: "text", value: v.value }]),
  );

  const kind = mediaKind(template);
  let headerMediaPath = kind ? (existing?.headerMediaPath ?? null) : null;
  const file = form.get("headerFile");
  try {
    if (kind && isFile(file)) headerMediaPath = await saveUpload(file, "whatsapp-media", { types: MEDIA_TYPES[kind], maxMb: kind === "image" ? 5 : 16 });
  } catch (e) {
    if (e instanceof UploadError) return { errors: { headerFile: [e.message] } };
    throw e;
  }
  if (d.removeMedia && !isFile(file)) headerMediaPath = null;

  const data = { name: d.name, templateId: template.id, variables, audience: { groupIds: d.groupIds, contactIds: d.contactIds }, headerMediaPath };
  let campaignId: number;
  if (existing) {
    await db.whatsAppCampaign.update({ where: { id: existing.id }, data });
    if (existing.headerMediaPath && existing.headerMediaPath !== headerMediaPath) await deleteUpload(existing.headerMediaPath);
    await logActivity("campaign_updated", `Broadcast “${d.name}” edited`, { campaignId: existing.id, adminId: admin.id });
    campaignId = existing.id;
  } else {
    const c = await db.whatsAppCampaign.create({ data: { ...data, status: "draft", createdById: admin.id } });
    await logActivity("campaign_created", `Broadcast “${d.name}” created`, { campaignId: c.id, adminId: admin.id });
    campaignId = c.id;
  }
  refresh();
  redirect(`/admin/whatsapp/broadcasts/${campaignId}?saved=1`);
}

export async function launchCampaign(id: number, _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  const c = await db.whatsAppCampaign.findUnique({ where: { id } });
  if (!c || c.startedAt || !["draft", "paused", "scheduled"].includes(c.status)) return { error: "This broadcast can’t be sent now." };
  if (form.get("confirm") !== "on") return { errors: { confirm: ["Please confirm your customers agreed to WhatsApp messages."] } };
  const issues = await problems(c);
  if (issues.length) return { error: `Not ready to send. ${issues.join(" ")}` };
  let at: Date | null = null;
  if (form.get("when") === "later") {
    const v = String(form.get("scheduledAt") ?? "");
    at = v ? new Date(`${v}:00+05:30`) : null;
    if (!at || Number.isNaN(at.getTime())) return { errors: { scheduledAt: ["Pick a date and time"] } };
    if (at.getTime() < Date.now() - 60_000) return { errors: { scheduledAt: ["Pick a time in the future"] } };
  }
  const result = await launch(c.id, at, admin.id);
  if (result === "sending") after(() => runCampaign(c.id).then(() => undefined).catch((e) => console.error("[whatsapp] send failed:", e)));
  refresh();
  return {
    ok: result === "scheduled" ? `Broadcast scheduled for ${at!.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : "Broadcast is sending",
  };
}

export async function pauseCampaignNow(id: number): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  await pauseCampaign(id, "Paused", true, admin.id);
  refresh();
  return { ok: "Broadcast paused" };
}

export async function resumeCampaignNow(id: number): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  const c = await db.whatsAppCampaign.findUnique({ where: { id } });
  if (!c || c.status !== "paused") return { error: "This broadcast isn’t paused." };
  const issues = await problems(c, Math.max(1, c.recipientsCount));
  if (issues.length) return { error: `Can’t resume yet. ${issues.join(" ")}` };
  await resumeCampaign(id, admin.id);
  after(() => runCampaign(id).then(() => undefined).catch((e) => console.error("[whatsapp] send failed:", e)));
  refresh();
  return { ok: "Sending resumed" };
}

export async function cancelCampaignNow(id: number): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  await cancelCampaign(id, admin.id);
  refresh();
  return { ok: "Broadcast cancelled" };
}

export async function duplicateCampaignNow(id: number): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  const copy = await duplicateCampaign(id, admin.id);
  refresh();
  redirect(`/admin/whatsapp/broadcasts/${copy}/edit`);
}

export async function deleteCampaign(id: number): Promise<FormState> {
  await requireAdmin("whatsapp.delete");
  const c = await db.whatsAppCampaign.findUnique({ where: { id } });
  if (!c) return { error: "Broadcast not found." };
  if (c.status !== "draft" && !isFinished(c.status)) return { error: "Pause or cancel the broadcast before deleting it." };
  await db.whatsAppCampaign.delete({ where: { id } });
  await deleteUpload(c.headerMediaPath);
  refresh();
  return { ok: "Broadcast deleted" };
}

/** Live "Audience & cost" box on the broadcast form. */
export async function audienceSummary(groupIds: number[], contactIds: number[], templateId: number | null, campaignId: number | null) {
  await requireAdmin("whatsapp.view");
  const clean = (l: unknown) => (Array.isArray(l) ? l.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 5000) : []);
  return summary({ id: Number(campaignId) || 0, templateId: Number(templateId) || null, audience: { groupIds: clean(groupIds), contactIds: clean(contactIds) } });
}

/** Audience picker: contacts by name or number. */
export async function searchContacts(q: string): Promise<{ id: number; label: string }[]> {
  await requireAdmin("whatsapp.view");
  const term = String(q ?? "").trim().slice(0, 50);
  if (!term) return [];
  const digits = term.replace(/\D/g, "");
  const rows = await db.whatsAppContact.findMany({
    where: { OR: [{ name: like(term) }, ...(digits.length >= 3 ? [{ phoneE164: like(digits) }] : [])] },
    take: 30,
    orderBy: { name: "asc" },
  });
  return rows.map((c) => ({ id: c.id, label: `${c.name || c.phoneE164} · ${formatPhone(c.phoneE164)}` }));
}

// ───────────────────────── Contacts ─────────────────────────

const ContactSchema = z.object({
  name: z.string().trim().max(120).transform((v) => v || null),
  phone: z.string().trim().min(1, "Enter the WhatsApp number"),
  consentStatus: z.enum(["unknown", "opted_in", "opted_out"]),
  consentNote: z.string().trim().max(500).transform((v) => v || null),
  isInvalid: z.preprocess((v) => v === "on", z.boolean()),
});

export async function saveContact(id: number | null, _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  const parsed = ContactSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;
  const phone = normalizePhone(d.phone);
  if (!phone) return { errors: { phone: ["Enter a 10-digit Indian mobile number."] } };
  if (await db.whatsAppContact.findFirst({ where: { phoneE164: phone, id: { not: id ?? 0 } } })) return { errors: { phone: ["This number is already in your contacts."] } };
  if (d.consentStatus === "opted_in" && !d.consentNote) return { errors: { consentNote: ["Write how they agreed."] } };

  const existing = id ? await db.whatsAppContact.findUnique({ where: { id } }) : null;
  if (id && !existing) return { error: "Contact not found." };
  const consentChanged = d.consentStatus !== (existing?.consentStatus ?? "unknown");
  const stamp =
    consentChanged && d.consentStatus === "opted_in"
      ? { consentAt: new Date(), consentSource: "manual", optedOutAt: null, optOutReason: null }
      : consentChanged && d.consentStatus === "opted_out"
        ? { optedOutAt: new Date(), optOutReason: `Changed by ${admin.name}` }
        : {};

  const custom: Record<string, string> = {};
  const keys = form.getAll("fieldKey").map(String);
  const values = form.getAll("fieldValue").map(String);
  keys.forEach((k, i) => {
    const key = k.trim().slice(0, 60);
    if (key && values[i]?.trim()) custom[key] = values[i].trim().slice(0, 255);
  });
  const groupIds = ids(form, "groupIds");
  const data = {
    name: d.name,
    phoneE164: phone,
    consentStatus: d.consentStatus,
    consentNote: d.consentNote,
    customFields: Object.keys(custom).length ? custom : undefined,
    ...stamp,
  };
  if (existing) {
    await db.whatsAppContact.update({ where: { id: existing.id }, data: { ...data, customFields: Object.keys(custom).length ? custom : {}, isInvalid: d.isInvalid, groups: { set: groupIds.map((g) => ({ id: g })) } } });
    if (consentChanged) await logActivity("contact_consent", `${d.name || phone}: marketing permission set to ${CONSENT[d.consentStatus].label}`, { adminId: admin.id });
  } else {
    await db.whatsAppContact.create({ data: { ...data, groups: { connect: groupIds.map((g) => ({ id: g })) } } });
  }
  refresh();
  return { ok: existing ? "Contact saved" : "Contact added" };
}

export async function deleteContact(id: number): Promise<FormState> {
  await requireAdmin("whatsapp.delete");
  await db.whatsAppContact.deleteMany({ where: { id } });
  refresh();
  return { ok: "Contact deleted" };
}

export async function bulkContacts(action: "addToGroup" | "removeFromGroup" | "optIn" | "optOut" | "delete", _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin(action === "delete" ? "whatsapp.delete" : "whatsapp.edit");
  const selected = ids(form).slice(0, 5000);
  if (!selected.length) return { error: "Select some contacts first." };
  if (action === "addToGroup" || action === "removeFromGroup") {
    const groupId = Number(form.get("groupId"));
    if (!groupId) return { errors: { groupId: ["Choose a group"] } };
    await db.whatsAppGroup.update({ where: { id: groupId }, data: { contacts: action === "addToGroup" ? { connect: selected.map((id) => ({ id })) } : { disconnect: selected.map((id) => ({ id })) } } });
    refresh();
    return { ok: action === "addToGroup" ? "Added to group" : "Removed from group" };
  }
  if (action === "optIn") {
    const note = String(form.get("note") ?? "").trim().slice(0, 500);
    if (!note) return { errors: { note: ["Write how they agreed"] } };
    const unknown = await db.whatsAppContact.findMany({ where: { id: { in: selected }, consentStatus: "unknown" }, select: { id: true } });
    for (const c of unknown) await optInContact(c.id, "manual", note);
    await logActivity("contact_consent", `${unknown.length} contacts marked as opted in`, { adminId: admin.id, properties: { note } });
    refresh();
    return { ok: "Permission updated" };
  }
  if (action === "optOut") {
    for (const id of selected) await optOutContact(id, `Opted out by ${admin.name}`);
    await logActivity("contact_consent", `${selected.length} contacts opted out`, { adminId: admin.id });
    refresh();
    return { ok: "Opted out" };
  }
  await db.whatsAppContact.deleteMany({ where: { id: { in: selected } } });
  refresh();
  return { ok: `${selected.length} contacts deleted` };
}

function importOptions(form: FormData): ImportOptions | FormState {
  const consent = form.get("consent") === "on";
  const consentNote = String(form.get("consentNote") ?? "").trim().slice(0, 500) || null;
  if (consent && !consentNote) return { errors: { consentNote: ["Write how they agreed"] } };
  return { groupIds: ids(form, "groupIds"), consent, consentNote };
}

/** Runs after the response; the admin gets a bell notification when it's done. */
function runImport(adminId: number, label: string, job: () => Promise<Awaited<ReturnType<typeof importCsv>>>, consent: boolean, groupIds: number[]) {
  after(async () => {
    try {
      const stats = await job();
      const s = importSummary(stats);
      await logActivity("contacts_imported", `${label}: ${s}`, { adminId, properties: { ...stats, groupIds, consent } });
      await db.adminNotification.create({ data: { adminId, title: "WhatsApp contacts imported", body: s, icon: "message", url: "/admin/whatsapp/contacts" } });
    } catch (e) {
      console.error("[whatsapp] import failed:", e);
      await db.adminNotification.create({ data: { adminId, title: "WhatsApp contact import failed", body: "Please check the file is a CSV with a phone column and try again.", icon: "warning", url: "/admin/whatsapp/contacts" } });
    }
    revalidatePath("/admin/whatsapp", "layout");
  });
}

export async function importCsvFile(_s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  const file = form.get("file");
  if (!isFile(file)) return { errors: { file: ["Choose a CSV file"] } };
  if (file.size > 20 * 1024 * 1024) return { errors: { file: ["The file is larger than 20 MB."] } };
  if (!/\.(csv|txt)$/i.test(file.name)) return { errors: { file: ["Upload a .csv file"] } };
  const opts = importOptions(form);
  if (!("groupIds" in (opts ?? {}))) return opts as FormState;
  const o = opts as ImportOptions;
  const text = await file.text();
  runImport(admin.id, "CSV import", () => importCsv(text, o), o.consent, o.groupIds);
  return { ok: "Import started. You will get a notification when it is done." };
}

export async function importWebsiteCustomers(_s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("whatsapp.edit");
  const opts = importOptions(form);
  if (!("groupIds" in (opts ?? {}))) return opts as FormState;
  const o = opts as ImportOptions;
  runImport(admin.id, "Website customers import", () => importCustomers(o), o.consent, o.groupIds);
  return { ok: "Import started. You will get a notification when it is done." };
}

// ───────────────────────── Groups ─────────────────────────

const GroupSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(100),
  description: z.string().trim().max(500).transform((v) => v || null),
});

export async function saveGroup(id: number | null, _s: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("whatsapp.edit");
  const parsed = GroupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  if (await db.whatsAppGroup.findFirst({ where: { name: parsed.data.name, id: { not: id ?? 0 } } })) return { errors: { name: ["A group with this name already exists."] } };
  if (id) await db.whatsAppGroup.update({ where: { id }, data: parsed.data });
  else await db.whatsAppGroup.create({ data: parsed.data });
  refresh();
  return { ok: id ? "Group saved" : "Group created" };
}

export async function deleteGroup(id: number): Promise<FormState> {
  await requireAdmin("whatsapp.delete");
  await db.whatsAppGroup.deleteMany({ where: { id } });
  refresh();
  return { ok: "Group deleted" };
}
