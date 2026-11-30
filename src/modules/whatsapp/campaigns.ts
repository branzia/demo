import "server-only";
import { db } from "@/lib/db";
import type { Prisma, WhatsAppCampaign, WhatsAppTemplate } from "@/generated/prisma/client";
import type { WhatsAppRecipientStatus } from "@/generated/prisma/enums";
import { absUrl } from "@/modules/notifications/mail-layout";
import { WA } from "./config";
import { waApi, WhatsAppApiError, describeError } from "./api";
import { accountToken, currentAccount, logActivity } from "./account";
import { acceptedCount, dailyLimit, pricingCategory, templateStatusLabel } from "./labels";
import { buildComponents, missing, type Variables } from "./render";

/**
 * Broadcasts: who gets them, what they cost, and sending.
 *
 * Sending runs inside the worker's one-minute tick (and right after "Send now"): due
 * recipients are claimed one at a time (pending → sending with a conditional update), so
 * two runners never send the same message twice. Pausing or cancelling stops a runner
 * within a few messages.
 */

const ACCEPTED: WhatsAppRecipientStatus[] = ["sent", "delivered", "read"];
const OPEN: WhatsAppRecipientStatus[] = ["pending", "queued", "sending"];
const MAX_ATTEMPTS = 4;
/** a send that hasn't finished by then is treated as lost */
const STALE_MS = 15 * 60_000;

export type Audience = { groupIds: number[]; contactIds: number[] };

export function audienceOf(c: Pick<WhatsAppCampaign, "audience">): Audience {
  const a = (c.audience ?? {}) as { groupIds?: unknown[]; contactIds?: unknown[] };
  const ids = (v: unknown[] | undefined) => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);
  return { groupIds: ids(a.groupIds), contactIds: ids(a.contactIds) };
}

// ───────────────────────── Audience ─────────────────────────

function selectedWhere({ groupIds, contactIds }: Audience): Prisma.WhatsAppContactWhereInput {
  const or: Prisma.WhatsAppContactWhereInput[] = [];
  if (contactIds.length) or.push({ id: { in: contactIds } });
  if (groupIds.length) or.push({ groups: { some: { id: { in: groupIds } } } });
  return or.length ? { OR: or } : { id: -1 };
}

/** Contacts who will actually get it: opted in, on WhatsApp, and not sent this template recently. */
export function eligibleWhere(a: Audience, templateId: number | null, exceptCampaignId: number | null = null): Prisma.WhatsAppContactWhereInput {
  const where: Prisma.WhatsAppContactWhereInput = { AND: [selectedWhere(a), { consentStatus: "opted_in", isInvalid: false }] };
  if (templateId && WA.dedupeHours > 0) {
    (where.AND as Prisma.WhatsAppContactWhereInput[]).push({
      recipients: {
        none: {
          status: { in: [...ACCEPTED, "unknown"] },
          sentAt: { gte: new Date(Date.now() - WA.dedupeHours * 3_600_000) },
          campaign: { templateId, ...(exceptCampaignId && { id: { not: exceptCampaignId } }) },
        },
      },
    });
  }
  return where;
}

export type Breakdown = { selected: number; eligible: number; noConsent: number; optedOut: number; invalid: number; recentlySent: number };

export async function breakdown(a: Audience, templateId: number | null, exceptCampaignId: number | null = null): Promise<Breakdown> {
  const sel = selectedWhere(a);
  const [selected, optedOut, noConsent, invalid, eligible] = await Promise.all([
    db.whatsAppContact.count({ where: sel }),
    db.whatsAppContact.count({ where: { AND: [sel, { consentStatus: "opted_out" }] } }),
    db.whatsAppContact.count({ where: { AND: [sel, { consentStatus: "unknown" }] } }),
    db.whatsAppContact.count({ where: { AND: [sel, { consentStatus: "opted_in", isInvalid: true }] } }),
    db.whatsAppContact.count({ where: eligibleWhere(a, templateId, exceptCampaignId) }),
  ]);
  const consented = selected - optedOut - noConsent - invalid;
  return { selected, eligible, noConsent, optedOut, invalid, recentlySent: Math.max(0, consented - eligible) };
}

// ───────────────────────── Cost ─────────────────────────

export type RateSnapshot = { currency: string; taxPercent: number; rates: { marketing: number; utility: number; authentication: number } };
export const rateSnapshot = (): RateSnapshot => ({ currency: WA.currency, taxPercent: WA.taxPercent, rates: { ...WA.rates } });

/** price of one delivered message (before tax); service / free-entry messages cost nothing */
export function rateFor(s: RateSnapshot, category: string): number {
  const c = category.toLowerCase();
  const key = c === "utility" ? "utility" : c.startsWith("authentication") ? "authentication" : c.startsWith("marketing") ? "marketing" : null;
  return key ? Number(s.rates[key] ?? 0) : 0;
}

export type Estimate = { recipients: number; rate: number; subtotal: number; tax: number; total: number; taxPercent: number; currency: string };
export function estimate(recipients: number, category: string, s: RateSnapshot = rateSnapshot()): Estimate {
  const rate = rateFor(s, category);
  const subtotal = Math.round(recipients * rate * 10000) / 10000;
  const tax = Math.round(((subtotal * s.taxPercent) / 100) * 10000) / 10000;
  return { recipients, rate, subtotal, tax, total: Math.round((subtotal + tax) * 100) / 100, taxPercent: s.taxPercent, currency: s.currency };
}

export type Summary = { audience: Breakdown; estimate: Estimate };

export async function summary(c: Pick<WhatsAppCampaign, "id" | "audience" | "templateId"> & { template?: Pick<WhatsAppTemplate, "category"> | null }): Promise<Summary> {
  const tpl = c.template ?? (c.templateId ? await db.whatsAppTemplate.findUnique({ where: { id: c.templateId }, select: { category: true } }) : null);
  const audience = await breakdown(audienceOf(c), c.templateId, c.id || null);
  return { audience, estimate: estimate(audience.eligible, pricingCategory(tpl?.category)) };
}

// ───────────────────────── Checks & lifecycle ─────────────────────────

/** Reasons it can't be sent yet, in plain words. Empty = ready. */
export async function problems(c: WhatsAppCampaign, eligibleCount?: number): Promise<string[]> {
  const out: string[] = [];
  if (!(await currentAccount())) out.push("WhatsApp isn’t connected yet.");
  const t = c.templateId ? await db.whatsAppTemplate.findUnique({ where: { id: c.templateId } }) : null;
  if (!t) out.push("Choose a message template.");
  else {
    if (t.status !== "APPROVED") out.push(`The template isn’t approved by WhatsApp (${templateStatusLabel(t.status)}).`);
    for (const label of missing(t, (c.variables ?? {}) as Variables, c.headerMediaPath)) out.push(`Fill in “${label}”.`);
  }
  const n = eligibleCount ?? (await db.whatsAppContact.count({ where: eligibleWhere(audienceOf(c), c.templateId, c.id) }));
  if (n === 0) out.push("Nobody in the chosen audience can receive it. Add opted-in contacts.");
  return out;
}

const ist = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);

/** Send now, or schedule for later. The caller checks problems() first. */
export async function launch(campaignId: number, at: Date | null, adminId: number | null): Promise<"scheduled" | "sending"> {
  const c = await db.whatsAppCampaign.findUniqueOrThrow({ where: { id: campaignId } });
  if (at && at.getTime() > Date.now()) {
    await db.whatsAppCampaign.update({ where: { id: c.id }, data: { status: "scheduled", scheduledAt: at, pausedReason: null } });
    await logActivity("campaign_scheduled", `Broadcast “${c.name}” scheduled for ${ist(at)}`, { campaignId: c.id, adminId });
    return "scheduled";
  }
  await startCampaign(c.id, adminId);
  return "sending";
}

/** Freeze prices, mark as sending and build the recipient list. */
export async function startCampaign(campaignId: number, adminId: number | null = null) {
  const c = await db.whatsAppCampaign.findUniqueOrThrow({ where: { id: campaignId }, include: { template: { select: { category: true } } } });
  const snap = rateSnapshot();
  const s = await summary(c);
  await db.whatsAppCampaign.update({
    where: { id: c.id },
    data: {
      status: "sending",
      startedAt: c.startedAt ?? new Date(),
      scheduledAt: c.scheduledAt ?? new Date(),
      pausedReason: null,
      rateSnapshot: snap,
      currency: snap.currency,
      taxPercent: snap.taxPercent,
      estimatedCost: s.estimate.subtotal,
    },
  });
  await logActivity("campaign_started", `Broadcast “${c.name}” started sending to ${s.audience.eligible} contacts`, {
    campaignId: c.id,
    adminId,
    properties: { eligible: s.audience.eligible, estimate: s.estimate.total },
  });
  await prepareRecipients(c.id);
}

/** Copy the eligible contacts into the outbox. The unique (campaign, contact) key makes it safe to run twice. */
export async function prepareRecipients(campaignId: number) {
  const c = await db.whatsAppCampaign.findUniqueOrThrow({ where: { id: campaignId } });
  if (c.status !== "sending") return;
  const where = eligibleWhere(audienceOf(c), c.templateId, c.id);
  let cursor = 0;
  for (;;) {
    const batch = await db.whatsAppContact.findMany({ where: { AND: [where, { id: { gt: cursor } }] }, select: { id: true, phoneE164: true }, orderBy: { id: "asc" }, take: 1000 });
    if (!batch.length) break;
    await db.whatsAppCampaignRecipient.createMany({ data: batch.map((x) => ({ campaignId: c.id, contactId: x.id, phoneE164: x.phoneE164 })), skipDuplicates: true });
    cursor = batch[batch.length - 1].id;
  }
  await db.whatsAppCampaign.update({ where: { id: c.id }, data: { recipientsCount: await db.whatsAppCampaignRecipient.count({ where: { campaignId: c.id } }) } });
}

export async function pauseCampaign(campaignId: number, reason: string, byAdmin = false, adminId: number | null = null) {
  const c = await db.whatsAppCampaign.findUnique({ where: { id: campaignId } });
  if (!c || (c.status !== "scheduled" && c.status !== "sending")) return;
  await db.whatsAppCampaign.update({ where: { id: c.id }, data: { status: "paused", pausedReason: byAdmin ? null : reason.slice(0, 255) } });
  await db.whatsAppCampaignRecipient.updateMany({ where: { campaignId: c.id, status: "queued" }, data: { status: "pending", queuedAt: null } });
  await logActivity("campaign_paused", `Broadcast “${c.name}” paused${byAdmin ? "" : `: ${reason}`}`, { campaignId: c.id, adminId });
  await refreshStats(c.id);
}

export async function resumeCampaign(campaignId: number, adminId: number | null) {
  const c = await db.whatsAppCampaign.findUnique({ where: { id: campaignId } });
  if (!c || c.status !== "paused") return;
  await logActivity("campaign_resumed", `Broadcast “${c.name}” resumed`, { campaignId: c.id, adminId });
  if (!c.startedAt) {
    await launch(c.id, c.scheduledAt && c.scheduledAt.getTime() > Date.now() ? c.scheduledAt : null, adminId);
    return;
  }
  await db.whatsAppCampaign.update({ where: { id: c.id }, data: { status: "sending", pausedReason: null } });
}

export async function cancelCampaign(campaignId: number, adminId: number | null) {
  const c = await db.whatsAppCampaign.findUnique({ where: { id: campaignId } });
  if (!c || c.status === "completed" || c.status === "cancelled") return;
  await db.whatsAppCampaign.update({ where: { id: c.id }, data: { status: "cancelled", completedAt: new Date(), pausedReason: null } });
  await db.whatsAppCampaignRecipient.updateMany({ where: { campaignId: c.id, status: { in: ["pending", "queued"] } }, data: { status: "skipped", errorTitle: "Broadcast cancelled", queuedAt: null } });
  await logActivity("campaign_cancelled", `Broadcast “${c.name}” cancelled`, { campaignId: c.id, adminId });
  await refreshStats(c.id);
}

/** A new draft with the same message and audience. */
export async function duplicateCampaign(campaignId: number, adminId: number | null): Promise<number> {
  const c = await db.whatsAppCampaign.findUniqueOrThrow({ where: { id: campaignId } });
  const copy = await db.whatsAppCampaign.create({
    data: {
      name: `${c.name} (copy)`.slice(0, 191),
      templateId: c.templateId,
      audience: c.audience ?? undefined,
      variables: c.variables ?? undefined,
      headerMediaPath: c.headerMediaPath,
      status: "draft",
      createdById: adminId,
    },
  });
  await logActivity("campaign_created", `Broadcast “${copy.name}” created`, { campaignId: copy.id, adminId });
  return copy.id;
}

/** Recount counters and cost from the recipients. */
export async function refreshStats(campaignId: number) {
  const [groups, replies, cost] = await Promise.all([
    db.whatsAppCampaignRecipient.groupBy({ by: ["status"], where: { campaignId }, _count: { _all: true } }),
    db.whatsAppCampaignRecipient.count({ where: { campaignId, repliedAt: { not: null } } }),
    db.whatsAppCampaignRecipient.aggregate({ where: { campaignId }, _sum: { cost: true } }),
  ]);
  const n = (...s: WhatsAppRecipientStatus[]) => groups.filter((g) => s.includes(g.status)).reduce((t, g) => t + g._count._all, 0);
  await db.whatsAppCampaign.update({
    where: { id: campaignId },
    data: {
      recipientsCount: groups.reduce((t, g) => t + g._count._all, 0),
      sentCount: n("sent"),
      deliveredCount: n("delivered"),
      readCount: n("read"),
      failedCount: n("failed", "unknown"),
      skippedCount: n("skipped"),
      repliesCount: replies,
      actualCost: Number(cost._sum.cost ?? 0),
    },
  });
}

async function finishIfDone(campaignId: number) {
  const c = await db.whatsAppCampaign.findUnique({ where: { id: campaignId } });
  if (!c || c.status !== "sending") return;
  if (await db.whatsAppCampaignRecipient.count({ where: { campaignId, status: { in: OPEN } } })) return;
  await db.whatsAppCampaign.update({ where: { id: c.id }, data: { status: "completed", completedAt: new Date() } });
  await refreshStats(c.id);
  const done = await db.whatsAppCampaign.findUniqueOrThrow({ where: { id: c.id } });
  await logActivity("campaign_completed", `Broadcast “${c.name}” finished: ${acceptedCount(done)} sent, ${done.failedCount} failed`, { campaignId: c.id });
}

/** People the number may still start conversations with in this rolling 24 hours. Null = no limit. */
export async function dailyRoom(): Promise<number | null> {
  const limit = dailyLimit((await currentAccount())?.messagingLimitTier);
  if (limit === null) return null;
  const [reached, inFlight] = await Promise.all([
    db.whatsAppCampaignRecipient.findMany({ where: { status: { in: [...ACCEPTED, "unknown"] }, sentAt: { gte: new Date(Date.now() - 86_400_000) } }, distinct: ["contactId"], select: { contactId: true } }),
    db.whatsAppCampaignRecipient.count({ where: { status: { in: ["queued", "sending"] } } }),
  ]);
  return Math.max(0, limit - reached.length - inFlight);
}

// ───────────────────────── Sending ─────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Recipients stuck in a send that died: back to pending, or "no confirmation" if the send was in flight. */
async function recoverStuck(campaignId: number) {
  const cutoff = new Date(Date.now() - STALE_MS);
  await db.whatsAppCampaignRecipient.updateMany({ where: { campaignId, status: "queued", queuedAt: { lt: cutoff } }, data: { status: "pending", queuedAt: null } });
  const stuck = await db.whatsAppCampaignRecipient.findMany({ where: { campaignId, status: "sending", updatedAt: { lt: cutoff } }, select: { id: true, sentAt: true, updatedAt: true } });
  for (const r of stuck) {
    await db.whatsAppCampaignRecipient.update({ where: { id: r.id }, data: { status: "unknown", errorCode: "timeout", errorTitle: describeError("timeout"), sentAt: r.sentAt ?? r.updatedAt } });
  }
}

/**
 * Send due messages of one campaign for up to `budgetMs`. Returns how many were attempted.
 * Safe to run from several places at once.
 */
export async function runCampaign(campaignId: number, budgetMs = 50_000): Promise<number> {
  const started = Date.now();
  const c = await db.whatsAppCampaign.findUnique({ where: { id: campaignId }, include: { template: true } });
  if (!c || c.status !== "sending") return 0;
  if (c.recipientsCount === 0 && !(await db.whatsAppCampaignRecipient.count({ where: { campaignId } }))) await prepareRecipients(c.id);
  await recoverStuck(c.id);

  const account = await currentAccount();
  if (!account || c.template?.status !== "APPROVED") {
    await pauseCampaign(c.id, account ? "The template is no longer approved in WhatsApp" : "WhatsApp is not connected");
    return 0;
  }
  const token = accountToken(account);
  const mediaUrl = c.headerMediaPath ? absUrl(c.headerMediaPath) : null;
  const room = await dailyRoom();
  const limit = room === null ? 3000 : Math.min(3000, room);
  const due = await db.whatsAppCampaignRecipient.findMany({
    where: { campaignId: c.id, status: "pending", OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
    orderBy: { id: "asc" },
    take: limit,
    select: { id: true },
  });

  const gap = 1000 / Math.max(1, WA.sendRate);
  let attempted = 0;
  for (const { id } of due) {
    if (Date.now() - started > budgetMs) break;
    if (attempted % 10 === 0 && attempted > 0) {
      const status = (await db.whatsAppCampaign.findUnique({ where: { id: c.id }, select: { status: true } }))?.status;
      if (status !== "sending") return attempted; // paused or cancelled meanwhile
    }
    const claimed = await db.whatsAppCampaignRecipient.updateMany({ where: { id, status: "pending" }, data: { status: "sending", attempts: { increment: 1 } } });
    if (!claimed.count) continue;
    const r = await db.whatsAppCampaignRecipient.findUniqueOrThrow({ where: { id }, include: { contact: true } });
    if (r.contact.consentStatus !== "opted_in" || r.contact.isInvalid) {
      await db.whatsAppCampaignRecipient.update({ where: { id }, data: { status: "skipped", errorTitle: "No longer opted in" } });
      continue;
    }
    attempted++;
    const t0 = Date.now();
    try {
      const res = await waApi.sendTemplate(account.phoneNumberId, token, r.phoneE164, c.template.name, c.template.language, buildComponents(c.template, (c.variables ?? {}) as Variables, r.contact, mediaUrl), `r:${r.id}`);
      const wamid = ((res.messages as { id?: string }[] | undefined)?.[0]?.id as string) ?? null;
      await db.whatsAppCampaignRecipient.update({ where: { id }, data: { status: "sent", wamid, sentAt: new Date(), errorCode: null, errorTitle: null, queuedAt: null } });
      await db.whatsAppContact.update({ where: { id: r.contactId }, data: { lastMessageAt: new Date() } });
    } catch (e) {
      const err = e instanceof WhatsAppApiError ? e : new WhatsAppApiError(String((e as Error)?.message ?? e));
      if (await handleFailure(c.id, r, err)) return attempted;
    }
    const wait = gap - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
  }
  await finishIfDone(c.id);
  return attempted;
}

/** True when the whole campaign was paused. */
async function handleFailure(campaignId: number, r: { id: number; attempts: number; contactId: number; contact: { name: string | null; phoneE164: string } }, e: WhatsAppApiError): Promise<boolean> {
  const error = { errorCode: e.errorCode.slice(0, 20), errorTitle: e.friendly, queuedAt: null };
  if (e.ambiguous) {
    await db.whatsAppCampaignRecipient.update({ where: { id: r.id }, data: { status: "unknown", sentAt: new Date(), ...error } });
    return false;
  }
  if (e.pausesCampaign) {
    // not this person's fault: put them back so they get it once the problem is fixed
    await db.whatsAppCampaignRecipient.update({ where: { id: r.id }, data: { status: "pending", attempts: Math.max(0, r.attempts - 1), ...error } });
    await pauseCampaign(campaignId, e.friendly);
    return true;
  }
  if (e.isRetryable && r.attempts < MAX_ATTEMPTS) {
    const delay = 30_000 * 2 ** Math.max(0, r.attempts - 1); // 30 s, 60 s, 120 s…
    await db.whatsAppCampaignRecipient.update({ where: { id: r.id }, data: { status: "pending", nextAttemptAt: new Date(Date.now() + delay), ...error } });
    return false;
  }
  await db.whatsAppCampaignRecipient.update({ where: { id: r.id }, data: { status: "failed", failedAt: new Date(), ...error } });
  if (e.isOptOut) {
    await optOutContact(r.contactId, "Turned off marketing messages in WhatsApp");
    await logActivity("contact_opted_out", `${r.contact.name || r.contact.phoneE164} turned off marketing messages in WhatsApp`, { campaignId });
  } else if (e.isUndeliverable) {
    await db.whatsAppContact.update({ where: { id: r.contactId }, data: { isInvalid: true } });
  }
  return false;
}

export async function optOutContact(contactId: number, reason: string) {
  await db.whatsAppContact.update({ where: { id: contactId }, data: { consentStatus: "opted_out", optedOutAt: new Date(), optOutReason: reason.slice(0, 255) } });
}

export async function optInContact(contactId: number, source: string, note: string | null) {
  await db.whatsAppContact.update({
    where: { id: contactId },
    data: { consentStatus: "opted_in", consentSource: source, consentAt: new Date(), ...(note && { consentNote: note.slice(0, 500) }), optedOutAt: null, optOutReason: null },
  });
}

/** Every minute: start due scheduled broadcasts, send due messages, refresh counters. */
export async function tick(): Promise<string> {
  for (const c of await db.whatsAppCampaign.findMany({ where: { status: "scheduled", scheduledAt: { lte: new Date() } }, select: { id: true } })) await startCampaign(c.id);
  const sending = await db.whatsAppCampaign.findMany({ where: { status: "sending" }, select: { id: true } });
  let sent = 0;
  for (const c of sending) {
    sent += await runCampaign(c.id, Math.max(5_000, 50_000 / sending.length));
    await refreshStats(c.id);
  }
  // delivery / read receipts keep arriving after a broadcast finishes
  for (const c of await db.whatsAppCampaign.findMany({ where: { status: "completed", completedAt: { gte: new Date(Date.now() - 3 * 86_400_000) } }, select: { id: true } })) await refreshStats(c.id);
  return `${sending.length} sending, ${sent} messages sent`;
}
