import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import type { WhatsAppAccount } from "@/generated/prisma/client";
import type { WhatsAppRecipientStatus } from "@/generated/prisma/enums";
import { appSecret } from "./config";
import { describeError } from "./api";
import { currentAccount, logActivity } from "./account";
import { applyTemplateCategory, applyTemplateQuality, applyTemplateStatus } from "./templates";
import { optInContact, optOutContact, rateFor, rateSnapshot, type RateSnapshot } from "./campaigns";
import { dailyLimitLabel } from "./labels";
import { fromWhatsAppId } from "./phone";

/** WhatsApp Cloud API webhooks: delivery receipts, replies (STOP / START), template and number updates. */

type Json = Record<string, unknown>;

const STOP_WORDS = ["STOP", "UNSUBSCRIBE", "STOP PROMOTIONS", "STOP MESSAGES", "OPT OUT", "OPTOUT"];
const START_WORDS = ["START", "SUBSCRIBE", "OPT IN", "OPTIN", "RESUME PROMOTIONS"];
const RANK: Partial<Record<WhatsAppRecipientStatus, number>> = { sent: 1, delivered: 2, read: 3 };
const rank = (s: WhatsAppRecipientStatus) => RANK[s] ?? 0;

function validSignature(raw: string, header: string | null): boolean {
  const secret = appSecret();
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(raw).digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** False when the signature is wrong. */
export async function handleWhatsAppWebhook(raw: string, signature: string | null): Promise<boolean> {
  if (!validSignature(raw, signature)) {
    console.warn(`[whatsapp] webhook signature invalid (header ${signature ? "present" : "missing"})`);
    return false;
  }
  let payload: Json;
  try {
    payload = JSON.parse(raw) as Json;
  } catch {
    return true;
  }
  await processWebhook(payload).catch((e) => console.error("[whatsapp] webhook failed:", e));
  return true;
}

export async function processWebhook(payload: Json) {
  const account = await currentAccount();
  for (const entry of (payload.entry as Json[]) ?? []) {
    if (account && String(entry.id ?? "") !== account.wabaId) {
      console.info("[whatsapp] webhook for another account", entry.id);
      continue;
    }
    if (account) await db.whatsAppAccount.update({ where: { id: account.id }, data: { lastWebhookAt: new Date() } });
    for (const change of (entry.changes as Json[]) ?? []) {
      const value = (change.value ?? {}) as Json;
      switch (change.field) {
        case "messages":
          await messages(account, value);
          break;
        case "message_template_status_update":
          await applyTemplateStatus(value);
          break;
        case "template_category_update":
          await applyTemplateCategory(value);
          break;
        case "message_template_quality_update":
          await applyTemplateQuality(value);
          break;
        case "phone_number_quality_update":
          await qualityUpdate(account, value);
          break;
        case "account_update":
          await accountUpdate(account, value);
          break;
      }
    }
  }
}

async function messages(account: WhatsAppAccount | null, value: Json) {
  const phoneNumberId = String(((value.metadata ?? {}) as Json).phone_number_id ?? "");
  if (account && phoneNumberId && phoneNumberId !== account.phoneNumberId) return; // another number on the same business account
  for (const s of (value.statuses as Json[]) ?? []) await status(s);
  const profiles = new Map(((value.contacts as Json[]) ?? []).map((c) => [String(c.wa_id ?? ""), ((c.profile as Json)?.name as string) ?? null]));
  for (const m of (value.messages as Json[]) ?? []) await inbound(m, profiles.get(String(m.from ?? "")) ?? null);
}

async function status(s: Json) {
  const wamid = String(s.id ?? "");
  let r = wamid ? await db.whatsAppCampaignRecipient.findUnique({ where: { wamid }, include: { campaign: true, contact: true } }) : null;
  // the send response was lost (timeout): match by the id the message was tagged with
  const opaque = String(s.biz_opaque_callback_data ?? "");
  if (!r && opaque.startsWith("r:")) {
    r = await db.whatsAppCampaignRecipient.findFirst({ where: { id: Number(opaque.slice(2)) || 0, wamid: null }, include: { campaign: true, contact: true } });
  }
  if (!r) return;
  const at = s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date();
  const next = String(s.status ?? "") as WhatsAppRecipientStatus;
  const data: Record<string, unknown> = {};
  if (!r.wamid && wamid) data.wamid = wamid;

  if (next === "failed") {
    if (rank(r.status) < rank("delivered")) {
      const code = String(((s.errors as Json[] | undefined)?.[0] ?? {}).code ?? "");
      Object.assign(data, { status: "failed", failedAt: at, errorCode: code || null, errorTitle: describeError(code) });
      if (code === "131050" && r.contact.consentStatus !== "opted_out") {
        await optOutContact(r.contactId, "Turned off marketing messages in WhatsApp");
        await logActivity("contact_opted_out", `${r.contact.name || r.contact.phoneE164} turned off marketing messages in WhatsApp`, { campaignId: r.campaignId });
      } else if (code === "131026") {
        await db.whatsAppContact.update({ where: { id: r.contactId }, data: { isInvalid: true } });
      }
    }
  } else if (["sent", "delivered", "read"].includes(next) && rank(next) > rank(r.status)) {
    data.status = next;
    data.sentAt = r.sentAt ?? at;
    if (rank(next) >= rank("delivered")) data.deliveredAt = r.deliveredAt ?? at;
    if (next === "read") data.readAt = r.readAt ?? at;
    if (r.status === "unknown" || r.status === "failed") Object.assign(data, { errorCode: null, errorTitle: null, failedAt: null });
  }

  const pricing = s.pricing as Json | undefined;
  if (pricing && r.pricingCategory === null) {
    const billable = Boolean(pricing.billable);
    const category = String(pricing.category ?? "");
    const snap = (r.campaign.rateSnapshot as RateSnapshot | null) ?? rateSnapshot();
    Object.assign(data, { pricingCategory: category || null, billable, cost: billable ? rateFor(snap, category) : 0 });
  }
  if (Object.keys(data).length) await db.whatsAppCampaignRecipient.update({ where: { id: r.id }, data });
}

async function inbound(m: Json, profileName: string | null) {
  // India-only: messages from numbers outside India are ignored
  const phone = fromWhatsAppId(String(m.from ?? ""));
  const wamid = String(m.id ?? "");
  if (!phone || !wamid || (await db.whatsAppMessage.findUnique({ where: { wamid } }))) return;

  let contact = await db.whatsAppContact.findUnique({ where: { phoneE164: phone } });
  contact = contact
    ? await db.whatsAppContact.update({ where: { id: contact.id }, data: { lastInboundAt: new Date(), isInvalid: false, ...(!contact.name && profileName && { name: profileName }) } })
    : await db.whatsAppContact.create({ data: { phoneE164: phone, name: profileName, lastInboundAt: new Date() } });

  const type = String(m.type ?? "text");
  const part = (m[type] ?? {}) as Json;
  const interactive = (m.interactive ?? {}) as Json;
  const text =
    type === "text"
      ? String(part.body ?? "")
      : type === "button"
        ? String(part.text ?? "")
        : type === "interactive"
          ? String(((interactive.button_reply as Json)?.title ?? (interactive.list_reply as Json)?.title) ?? "")
          : type === "reaction"
            ? String(part.emoji ?? "")
            : String(part.caption ?? `[${type}]`);
  const buttonPayload = (((m.button as Json)?.payload ?? (interactive.button_reply as Json)?.id) as string) ?? null;

  const contextId = ((m.context as Json)?.id as string) ?? null;
  const recipient = contextId ? await db.whatsAppCampaignRecipient.findUnique({ where: { wamid: contextId } }) : null;
  if (recipient && !recipient.repliedAt && type !== "reaction") await db.whatsAppCampaignRecipient.update({ where: { id: recipient.id }, data: { repliedAt: new Date() } });

  await db.whatsAppMessage.create({
    data: { contactId: contact.id, recipientId: recipient?.id ?? null, direction: "in", wamid, type: type.slice(0, 20), text: text.slice(0, 4000), payload: buttonPayload ? { buttonPayload } : undefined },
  });

  // consent keywords
  const said = text.replace(/[^\p{L}\p{M}\p{N} ]/gu, "").trim().toUpperCase();
  const pl = String(buttonPayload ?? "").toUpperCase();
  const short = text.length > 40 ? `${text.slice(0, 40)}…` : text;
  const who = contact.name || contact.phoneE164;
  if (STOP_WORDS.includes(said) || STOP_WORDS.includes(pl)) {
    if (contact.consentStatus !== "opted_out") {
      await optOutContact(contact.id, `Replied “${short}” on WhatsApp`);
      await logActivity("contact_opted_out", `${who} opted out by replying “${short}”`);
    }
  } else if (START_WORDS.includes(said) && contact.consentStatus !== "opted_in") {
    await optInContact(contact.id, "whatsapp_reply", `Sent “${short}” on WhatsApp on ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`);
    await logActivity("contact_opted_in", `${who} opted in by replying “${short}”`);
  }
}

async function qualityUpdate(account: WhatsAppAccount | null, value: Json) {
  if (!account) return;
  const tier = ((value.current_limit ?? value.messaging_limit_tier) as string) ?? null;
  const event = String(value.event ?? "").toUpperCase();
  const quality = event === "FLAGGED" ? "RED" : event === "UNFLAGGED" ? "GREEN" : null;
  await db.whatsAppAccount.update({ where: { id: account.id }, data: { ...(tier && { messagingLimitTier: tier }), ...(quality && { qualityRating: quality }) } });
  const label =
    event === "FLAGGED"
      ? "Number quality is low: WhatsApp may lower your messaging limit"
      : event === "UNFLAGGED"
        ? "Number quality is back to normal"
        : event === "UPGRADE"
          ? `Messaging limit raised to ${dailyLimitLabel(tier ?? account.messagingLimitTier)}`
          : event === "DOWNGRADE"
            ? `Messaging limit lowered to ${dailyLimitLabel(tier ?? account.messagingLimitTier)}`
            : "Number quality or limit changed";
  await logActivity("account_quality", label, { properties: { event, tier } });
}

async function accountUpdate(account: WhatsAppAccount | null, value: Json) {
  const event = String(value.event ?? "").toUpperCase();
  await logActivity("account_update", `WhatsApp account update: ${(event || "details changed").replace(/_/g, " ").toLowerCase()}`, { properties: { event } });
  if (account && ["DISABLED_UPDATE", "ACCOUNT_DELETED", "ACCOUNT_VIOLATION", "ACCOUNT_RESTRICTION"].includes(event)) {
    await db.whatsAppAccount.update({ where: { id: account.id }, data: { lastError: "WhatsApp has restricted this account. Check WhatsApp Manager." } });
  }
}
