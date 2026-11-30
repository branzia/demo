import "server-only";
import { db } from "@/lib/db";
import type { Prisma, SocialChannel, SocialContact } from "@/generated/prisma/client";
import { getSettings } from "@/modules/settings/service";
import { notifyStaff } from "@/modules/notifications/staff";
import { channelToken, syncSource } from "./channels";
import { metaApi, MetaApiError, type CardButton, type QuickReply, type Source } from "./meta-api";

/** Conversations: contacts, incoming messages and comments, and sending replies. */

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export const displayName = (c: Pick<SocialContact, "name" | "username" | "providerUserId">) => c.name || (c.username ? `@${c.username}` : `User ${c.providerUserId.slice(-4)}`);

/** Can we still message this person? Meta allows replies within 24 hours of their last message. */
export const canReply = (c: Pick<SocialContact, "lastInboundAt">) => Boolean(c.lastInboundAt && c.lastInboundAt.getTime() > Date.now() - 24 * 3_600_000);
export const botPaused = (c: Pick<SocialContact, "botPausedUntil">) => Boolean(c.botPausedUntil && c.botPausedUntil.getTime() > Date.now());

export async function findChannelForWebhook(source: Source, entryId: string) {
  const find = () =>
    db.socialChannel.findFirst({ where: { source, status: "connected", OR: [{ webhookId: entryId }, { providerAccountId: entryId }] } });
  // The first webhook after a deploy or a token change in .env.
  return (await find()) ?? ((await syncSource(source)) ? await find() : null);
}

export async function handleApiError(channel: SocialChannel, e: unknown) {
  const err = e instanceof MetaApiError ? e : new MetaApiError(String((e as Error)?.message ?? e));
  console.warn(`[meta] ${channel.source} API error ${err.code}: ${err.message}`);
  await db.socialChannel.update({ where: { id: channel.id }, data: { lastError: err.message.slice(0, 990), ...(err.isAuthError && { status: "error" }) } });
}

export async function upsertContact(channel: SocialChannel, providerUserId: string, name?: string | null) {
  let contact = await db.socialContact.findUnique({ where: { channelId_providerUserId: { channelId: channel.id, providerUserId } } });
  const created = !contact;
  contact ??= await db.socialContact.create({
    data: { channelId: channel.id, providerUserId, username: channel.source === "instagram" ? (name ?? null) : null, name: channel.source === "facebook" ? (name ?? null) : null },
  });
  if (created || (!contact.name && !contact.username)) {
    // Best effort: Meta only returns profile fields once the person has messaged or consented.
    try {
      const token = channelToken(channel);
      if (token) {
        const p = await metaApi(channel.source as Source).contactProfile(providerUserId, token);
        if (p.name || p.username || p.picture) {
          contact = await db.socialContact.update({
            where: { id: contact.id },
            data: { ...(p.name && { name: p.name.slice(0, 191) }), ...(p.username && { username: p.username.slice(0, 191) }), ...(p.picture && { profilePic: p.picture }) },
          });
        }
      }
    } catch {
      // not fatal
    }
  }
  return contact;
}

export async function storeInbound(channel: SocialChannel, senderId: string, mid: string | null, text: string, payload?: Prisma.InputJsonValue) {
  if (mid && (await db.socialMessage.findUnique({ where: { mid }, select: { id: true } }))) return null; // delivered twice
  const contact = await upsertContact(channel, senderId);
  let msg;
  try {
    msg = await db.socialMessage.create({ data: { contactId: contact.id, direction: "in", mid, text, payload: payload ?? undefined, status: "received" } });
  } catch {
    return null; // the same mid arrived at the same moment
  }
  await db.socialContact.update({
    where: { id: contact.id },
    data: { lastInboundAt: new Date(), lastMessageAt: new Date(), unreadCount: { increment: 1 }, lastMessagePreview: cut(text, 190), isDone: false },
  });
  await alertStaff(channel, contact, text);
  return msg;
}

/** One alert per contact per 3 minutes, so a burst of messages is one notification. */
async function alertStaff(channel: SocialChannel, contact: SocialContact, text: string) {
  const url = `/admin/instagram/inbox?c=${contact.id}`;
  const recent = await db.adminNotification.findFirst({ where: { url, createdAt: { gt: new Date(Date.now() - 3 * 60_000) } }, select: { id: true } });
  if (recent) return;
  const s = await getSettings();
  await notifyStaff({
    permission: "instagram.view",
    title: `${channel.source === "instagram" ? "Instagram" : "Messenger"} · ${displayName(contact)}`,
    body: cut(text, 120),
    icon: "message",
    url,
    data: { type: "conversation", id: String(contact.id), url: `/inbox/${contact.id}` },
    push: s.notify_new_message,
  });
}

export async function storeComment(channel: SocialChannel, c: { id: string; text: string; fromId: string; fromName?: string | null; mediaId?: string | null }) {
  if (await db.socialComment.findUnique({ where: { providerCommentId: c.id }, select: { id: true } })) return null;
  const contact = await upsertContact(channel, c.fromId, c.fromName);
  try {
    return await db.socialComment.create({
      data: {
        channelId: channel.id,
        contactId: contact.id,
        providerCommentId: c.id,
        providerMediaId: c.mediaId ?? null,
        fromName: (c.fromName ?? displayName(contact)).slice(0, 191),
        text: c.text,
        status: "new",
      },
    });
  } catch {
    return null;
  }
}

type ContactWithChannel = SocialContact & { channel: SocialChannel };

async function withChannel(contact: SocialContact | ContactWithChannel): Promise<ContactWithChannel> {
  return "channel" in contact && contact.channel ? contact : db.socialContact.findUniqueOrThrow({ where: { id: contact.id }, include: { channel: true } });
}

/** Send a DM (bot or staff) and log it in the conversation. */
export async function sendText(contactIn: SocialContact, text: string, sentBy = "bot", quickReplies: QuickReply[] = []) {
  const contact = await withChannel(contactIn);
  const channel = contact.channel;
  let msg = await db.socialMessage.create({
    data: { contactId: contact.id, direction: "out", text, sentBy: sentBy.slice(0, 40), status: "sent", payload: quickReplies.length ? { quickReplies } : undefined },
  });
  try {
    const token = channelToken(channel);
    if (!token) throw new MetaApiError("The channel is not connected.");
    const res = await metaApi(channel.source as Source).sendText(channel.providerAccountId ?? "", token, contact.providerUserId, text, quickReplies);
    msg = await db.socialMessage.update({ where: { id: msg.id }, data: { mid: (res.message_id as string) ?? null } });
  } catch (e) {
    msg = await db.socialMessage.update({ where: { id: msg.id }, data: { status: "failed", error: String((e as Error).message).slice(0, 990) } });
    await handleApiError(channel, e);
  }
  await db.socialContact.update({ where: { id: contact.id }, data: { lastMessageAt: new Date(), lastMessagePreview: cut(`${sentBy === "bot" ? "🤖 " : "You: "}${text}`, 190) } });
  return msg;
}

export async function sendCard(contactIn: SocialContact, card: { title: string; subtitle?: string | null; imageUrl?: string | null; buttons: CardButton[] }, sentBy = "bot") {
  const contact = await withChannel(contactIn);
  const channel = contact.channel;
  const msg = await db.socialMessage.create({
    data: {
      contactId: contact.id,
      direction: "out",
      text: `🛍 ${card.title}${card.subtitle ? ` · ${card.subtitle}` : ""}`,
      sentBy,
      status: "sent",
      payload: { card: { title: card.title, subtitle: card.subtitle ?? null, imageUrl: card.imageUrl ?? null, buttons: card.buttons } },
    },
  });
  try {
    const token = channelToken(channel);
    if (!token) throw new MetaApiError("The channel is not connected.");
    const res = await metaApi(channel.source as Source).sendCard(channel.providerAccountId ?? "", token, contact.providerUserId, card);
    await db.socialMessage.update({ where: { id: msg.id }, data: { mid: (res.message_id as string) ?? null } });
  } catch (e) {
    await db.socialMessage.update({ where: { id: msg.id }, data: { status: "failed", error: String((e as Error).message).slice(0, 990) } });
    await handleApiError(channel, e);
  }
}

/** A reply from staff (admin panel or mobile app). Pauses the bot for this person. */
export async function staffReply(contact: SocialContact, text: string, staffName: string) {
  const msg = await sendText(contact, text, staffName);
  const hours = Number((await getSettings()).bot_pause_hours) || 0;
  if (hours > 0) await db.socialContact.update({ where: { id: contact.id }, data: { botPausedUntil: new Date(Date.now() + hours * 3_600_000) } });
  return msg;
}

export async function markRead(contactIn: SocialContact) {
  if (!contactIn.unreadCount) return;
  const contact = await withChannel(contactIn);
  await db.socialContact.update({ where: { id: contact.id }, data: { unreadCount: 0 } });
  const token = channelToken(contact.channel);
  if (contact.channel.status === "connected" && token && canReply(contact)) {
    await metaApi(contact.channel.source as Source).markSeen(contact.channel.providerAccountId ?? "", token, contact.providerUserId);
  }
}
