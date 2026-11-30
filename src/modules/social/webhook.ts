import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import type { Prisma, SocialChannel } from "@/generated/prisma/client";
import { emit } from "@/modules/notifications/events";
import { findChannelForWebhook, storeComment, storeInbound } from "./inbox";
import { appSecret, type Source } from "./meta-api";

/**
 * Instagram and Facebook Page webhooks, sent straight from Meta to the shop's own app.
 * Set them up in the Meta app dashboard:
 *   Instagram → Webhooks: {APP_URL}/api/webhooks/meta/instagram (fields: comments, messages, messaging_postbacks)
 *   Page      → Webhooks: {APP_URL}/api/webhooks/meta/facebook  (fields: feed, messages, messaging_postbacks)
 * The verify token is META_WEBHOOK_VERIFY_TOKEN in .env.
 */

const OBJECTS: Record<Source, string> = { instagram: "instagram", facebook: "page" };

/** Is the X-Hub-Signature-256 header Meta's signature of this exact body? */
export function validSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type Json = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** Returns false when the signature is wrong. */
export async function handleMetaWebhook(source: Source, rawBody: string, signature: string | null): Promise<boolean> {
  if (!validSignature(rawBody, signature, appSecret(source))) {
    console.warn(`[meta] ${source} webhook signature invalid (header ${signature ? "present" : "missing"})`);
    return false;
  }
  let payload: Json;
  try {
    payload = JSON.parse(rawBody) as Json;
  } catch {
    return true;
  }
  if (payload.object !== OBJECTS[source]) return true;

  for (const entry of (payload.entry as Json[]) ?? []) {
    const channel = await findChannelForWebhook(source, str(entry.id));
    if (!channel) {
      console.info(`[meta] ${source} webhook for an unknown account ${str(entry.id)}`);
      continue;
    }
    await db.socialChannel.update({ where: { id: channel.id }, data: { lastWebhookAt: new Date() } });
    for (const event of (entry.messaging as Json[]) ?? []) await messagingEvent(channel, event);
    for (const change of (entry.changes as Json[]) ?? []) {
      const c = parseComment(source, change);
      if (c) await comment(channel, c);
    }
  }
  return true;
}

async function messagingEvent(channel: SocialChannel, event: Json) {
  const message = event.message as Json | undefined;
  const postback = event.postback as Json | undefined;
  const sender = str((event.sender as Json | undefined)?.id);
  if (message?.is_echo) return; // our own message echoed back
  if (!sender || sender === channel.providerAccountId || sender === channel.webhookId) return;

  let payload: string | null = null;
  let text: string;
  let mid: string | null;
  if (postback && !message) {
    payload = str(postback.payload) || null;
    text = str(postback.title) || payload || "";
    mid = str(postback.mid) || `pb:${sender}:${str(event.timestamp) || Date.now()}`;
  } else if (message) {
    payload = str((message.quick_reply as Json | undefined)?.payload) || null;
    text = str(message.text);
    const attachments = message.attachments as Json[] | undefined;
    if (!text && attachments?.length) text = `[${str(attachments[0].type) || "attachment"}]`;
    mid = str(message.mid) || null;
  } else {
    return; // read receipts, reactions…
  }
  if (!text && !payload) return;

  const extra: Json = {};
  if (payload) extra.payload = payload;
  if (message?.attachments) extra.attachments = message.attachments;
  const stored = await storeInbound(channel, sender, mid, text, Object.keys(extra).length ? (extra as Prisma.InputJsonValue) : undefined);
  if (stored) await emit({ type: "social.message", messageId: stored.id, payload });
}

type ParsedComment = { id: string; text: string | null; fromId: string; fromName: string | null; mediaId: string | null; self: boolean };

function parseComment(source: Source, change: Json): ParsedComment | null {
  const v = (change.value ?? {}) as Json;
  const from = (v.from ?? {}) as Json;
  if (source === "facebook") {
    if (change.field !== "feed" || v.item !== "comment" || (v.verb ?? "add") !== "add") return null;
    return { id: str(v.comment_id), text: (v.message as string) ?? null, fromId: str(from.id), fromName: (from.name as string) ?? null, mediaId: (v.post_id as string) ?? null, self: false };
  }
  if (change.field !== "comments") return null;
  return {
    id: str(v.id),
    text: (v.text as string) ?? null,
    fromId: str(from.id),
    fromName: (from.username as string) ?? null,
    mediaId: str((v.media as Json | undefined)?.id) || null,
    self: Boolean(from.self_ig_scoped_id),
  };
}

async function comment(channel: SocialChannel, c: ParsedComment) {
  if (!c.id || c.text === null || !c.fromId) return;
  // Our own comments (including the automation's public replies): never reply to ourselves.
  if (c.self || c.fromId === channel.providerAccountId || c.fromId === channel.webhookId) return;
  const stored = await storeComment(channel, { id: c.id, text: c.text, fromId: c.fromId, fromName: c.fromName, mediaId: c.mediaId });
  if (stored) await emit({ type: "social.comment", commentId: stored.id });
}

/** Meta's signed_request (deauthorize and data-deletion callbacks). */
export function parseSignedRequest(source: Source, signed: string | null): Json | null {
  if (!signed?.includes(".")) return null;
  const [sig, body] = signed.split(".", 2);
  const secret = appSecret(source);
  if (!secret) return null;
  const expected = createHmac("sha256", secret).update(body).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Json;
  } catch {
    return null;
  }
}
