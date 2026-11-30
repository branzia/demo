"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { getSettings, saveSettings } from "@/modules/settings/service";
import { channelToken, connectedChannel, isConnected, refreshProfile, subscribe, syncMedia } from "./channels";
import { canReply, staffReply } from "./inbox";
import { sendProductCard, syncIceBreakers } from "./engine";
import { metaApi, MetaApiError, isSource, type Source } from "./meta-api";
import { asList, ruleReady } from "./admin";
import {
  ChatMenuInput,
  CommentAutomationInput,
  commentBlockers,
  DmAutomationInput,
  dmBlockers,
  type RuleInput,
} from "./automation-input";

const refresh = () => revalidatePath("/admin/instagram", "layout");
const apiError = (e: unknown) => (e instanceof MetaApiError ? e.message : "Something went wrong. Please try again.");

// ───────────────────────── Dashboard / posts ─────────────────────────

export async function toggleAutomations(): Promise<FormState> {
  await requireAdmin("instagram.edit");
  const on = !(await getSettings()).automation_enabled;
  await saveSettings({ automation_enabled: on });
  refresh();
  return { ok: on ? "Automatic replies are ON" : "Automatic replies are paused" };
}

export async function syncChannel(source: string): Promise<FormState> {
  await requireAdmin("instagram.edit");
  if (!isSource(source)) return { error: "Unknown channel." };
  const channel = await connectedChannel(source);
  if (!channel) return { error: "This channel is not connected." };
  await db.socialChannel.update({ where: { id: channel.id }, data: { lastError: null } });
  await refreshProfile(channel);
  const n = await syncMedia(await db.socialChannel.findUniqueOrThrow({ where: { id: channel.id } }));
  const ok = await subscribe(await db.socialChannel.findUniqueOrThrow({ where: { id: channel.id } }));
  const after = await db.socialChannel.findUniqueOrThrow({ where: { id: channel.id } });
  refresh();
  return ok && !after.lastError ? { ok: `Synced ${n} posts` } : { error: "Sync finished with a problem. Please try again in a few minutes." };
}

export async function syncPosts(): Promise<FormState> {
  await requireAdmin("instagram.view");
  const channels = await db.socialChannel.findMany({ where: { status: "connected" } });
  let n = 0;
  for (const c of channels.filter(isConnected)) n += await syncMedia(c);
  refresh();
  return { ok: `Synced ${n} posts` };
}

// ───────────────────────── Automation rows ─────────────────────────

export async function setAutomationStatus(id: number, to: "pause" | "resume" | "live"): Promise<FormState> {
  await requireAdmin("instagram.edit");
  const a = await db.automation.findUnique({ where: { id }, include: { rules: true } });
  if (!a) return { error: "Automation not found." };
  if (to === "live") {
    const ready =
      a.trigger === "comment"
        ? a.rules.some((r) => r.enabled && ruleReady(r))
        : (Boolean(a.dmMessage?.trim()) || Boolean(a.productId)) && (a.matchAny || asList(a.keywords).length > 0);
    if (!ready) return { error: "Finish setting it up first: open it and complete the missing replies." };
  }
  await db.automation.update({ where: { id }, data: { status: to === "pause" ? "paused" : "active" } });
  refresh();
  return { ok: to === "pause" ? "Automation paused" : to === "resume" ? "Automation is live again" : "Automation is live" };
}

export async function deleteAutomation(id: number): Promise<FormState> {
  await requireAdmin("instagram.edit");
  await db.automation.deleteMany({ where: { id } });
  refresh();
  return { ok: "Automation deleted" };
}

// ───────────────────────── Comment automation builder ─────────────────────────

export type SaveResult = FormState & { automationId?: number; status?: string };

function ruleData(r: ReturnType<typeof CommentAutomationInput.parse>["rules"][number], pos: number, fallback: boolean) {
  return {
    name: r.name || (fallback ? "Any comment" : `Rule ${pos + 1}`),
    position: pos,
    matchAny: fallback,
    keywords: fallback ? [] : r.keywords,
    publicReplyEnabled: r.publicReplyEnabled,
    publicReplies: r.publicReplies.map((t) => t.trim()).filter(Boolean),
    dmEnabled: r.dmEnabled,
    dmMessage: r.dmMessage || null,
    productId: r.productId,
    createQuote: r.createQuote,
    enabled: r.enabled,
  };
}

export async function saveCommentAutomation(raw: CommentAutomationInput, goLive: boolean): Promise<SaveResult> {
  await requireAdmin("instagram.edit");
  const parsed = CommentAutomationInput.safeParse(raw);
  if (!parsed.success) return { error: "Some fields are not valid. Check the rules and try again." };
  const input = parsed.data;

  const media = input.scope === "specific_media" && input.mediaId ? await db.socialMedia.findUnique({ where: { id: input.mediaId } }) : null;
  if (input.scope === "specific_media" && !media) return { error: "That post is no longer available." };

  const blockers = commentBlockers(input.rules as RuleInput[], input.fallback as RuleInput | null);
  if (goLive && blockers.length) return { error: `Not ready to go live. ${blockers.join(" ")}` };

  const existing = input.automationId ? await db.automation.findFirst({ where: { id: input.automationId, trigger: "comment" } }) : null;
  // A live automation edited into an incomplete state drops back to draft.
  const status = blockers.length ? "draft" : goLive || existing?.status === "active" ? "active" : "draft";
  const caption = (media?.caption ?? "").replace(/\s+/g, " ").trim();

  const id = await db.$transaction(async (tx) => {
    const data = {
      mediaId: input.scope === "all_media" ? null : media!.id,
      name: input.scope === "all_media" ? "All posts & reels" : (caption ? (caption.length > 60 ? `${caption.slice(0, 59)}…` : caption) : "Post automation"),
      oncePerUser: input.oncePerUser,
      status,
    };
    const a = existing
      ? await tx.automation.update({ where: { id: existing.id }, data })
      : await tx.automation.create({ data: { ...data, trigger: "comment", channel: "both" } });

    const rows = [...input.rules.map((r) => ({ r, fallback: false })), ...(input.fallback ? [{ r: input.fallback, fallback: true }] : [])];
    const keep: number[] = [];
    for (const [pos, { r, fallback }] of rows.entries()) {
      const d = ruleData(r, pos, fallback);
      const own = r.id ? await tx.automationRule.findFirst({ where: { id: r.id, automationId: a.id } }) : null;
      const saved = own ? await tx.automationRule.update({ where: { id: own.id }, data: d }) : await tx.automationRule.create({ data: { ...d, automationId: a.id } });
      keep.push(saved.id);
    }
    await tx.automationRule.deleteMany({ where: { automationId: a.id, id: { notIn: keep.length ? keep : [0] } } });
    return a.id;
  });

  refresh();
  return {
    ok: status === "active" ? "Automation is live. New comments get answered automatically." : "Draft saved. It won't reply until you go live.",
    automationId: id,
    status,
  };
}

// ───────────────────────── DM auto replies ─────────────────────────

export async function saveDmAutomation(raw: DmAutomationInput, goLive: boolean): Promise<FormState> {
  await requireAdmin("instagram.edit");
  const parsed = DmAutomationInput.safeParse(raw);
  if (!parsed.success) return { error: "Some fields are not valid." };
  const d = parsed.data;
  const existing = d.automationId ? await db.automation.findFirst({ where: { id: d.automationId, trigger: "dm" } }) : null;
  if (d.automationId && !existing) return { error: "Auto-reply not found." };

  const otherAny = await db.automation.count({ where: { trigger: "dm", matchAny: true, id: { not: existing?.id ?? 0 } } });
  if (d.triggerMode === "any" && otherAny) return { error: 'Only one "Any message" reply is allowed. Edit the existing one instead.' };
  const blockers = dmBlockers(d, otherAny > 0);
  if (goLive && blockers.length) return { error: `Not ready to go live. ${blockers.join(" ")}` };
  const status = blockers.length ? "draft" : goLive || existing?.status === "active" ? "active" : "draft";

  const data = {
    name: d.name || (d.triggerMode === "any" ? "Any message" : `DM: ${d.keywords.slice(0, 3).join(", ")}`),
    channel: d.channel,
    matchAny: d.triggerMode === "any",
    keywords: d.triggerMode === "any" ? [] : d.keywords,
    dmMessage: d.message || null,
    productId: d.productId,
    createQuote: d.createQuote,
    oncePerUser: d.oncePerUser,
    status,
  };
  if (existing) await db.automation.update({ where: { id: existing.id }, data });
  else {
    const top = await db.automation.aggregate({ where: { trigger: "dm" }, _max: { priority: true } });
    await db.automation.create({ data: { ...data, trigger: "dm", priority: (top._max.priority ?? 0) + 10 } }); // new keyword replies go to the top
  }
  refresh();
  redirect(`/admin/instagram/dm-auto-reply?saved=${status === "active" ? "live" : "draft"}`);
}

/** Swap a keyword reply with its neighbour, then renumber priorities (top = highest). */
export async function moveDmAutomation(id: number, direction: -1 | 1): Promise<FormState> {
  await requireAdmin("instagram.edit");
  const list = await db.automation.findMany({ where: { trigger: "dm", matchAny: false }, orderBy: [{ priority: "desc" }, { id: "asc" }] });
  const i = list.findIndex((a) => a.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= list.length) return undefined;
  [list[i], list[j]] = [list[j], list[i]];
  await db.$transaction(list.map((a, k) => db.automation.update({ where: { id: a.id }, data: { priority: (list.length - k) * 10 } })));
  refresh();
  return undefined;
}

// ───────────────────────── Chat menu ─────────────────────────

export async function saveChatMenu(raw: ChatMenuInput, pushIceBreakers: boolean): Promise<FormState> {
  await requireAdmin("instagram.edit");
  const parsed = ChatMenuInput.safeParse(raw);
  if (!parsed.success) return { error: "Check the button texts (max 20 characters) and replies." };
  const m = parsed.data;
  if (m.welcomeEnabled && !m.welcomeMessage) return { error: "Write the welcome message, or turn it off." };
  if (m.items.some((i) => !i.title)) return { error: "Every menu button needs its button text." };
  await saveSettings({
    welcome_enabled: m.welcomeEnabled,
    welcome_message: m.welcomeMessage,
    bot_pause_hours: m.pauseHours,
    chat_menu: m.items.map((i) => ({ title: i.title, reply: i.reply, productId: i.productId, handover: i.handover })),
  });
  refresh();
  if (!pushIceBreakers) return { ok: "Chat menu saved" };

  const res = await syncIceBreakers();
  const entries = Object.entries(res);
  if (!entries.length) return { error: "Chat menu saved, but Instagram is not connected yet." };
  const failed = entries.filter(([, v]) => v !== "ok");
  return failed.length
    ? { error: `Saved. Some channels failed: ${failed.map(([k, v]) => `${k}: ${v}`).join(" · ")}` }
    : { ok: "Chat menu saved and ice breakers updated" };
}

// ───────────────────────── Comments ─────────────────────────

async function commentWithChannel(id: number) {
  const c = await db.socialComment.findUnique({ where: { id }, include: { channel: true } });
  if (!c) return { error: "Comment not found." } as const;
  const token = channelToken(c.channel);
  if (!isConnected(c.channel) || !token) return { error: "This channel is not connected." } as const;
  return { comment: c, token, api: metaApi(c.channel.source as Source) } as const;
}

export async function replyToComment(id: number, text: string): Promise<FormState> {
  await requireAdmin("instagram.view");
  const reply = String(text ?? "").trim();
  if (!reply) return { error: "Write a reply first." };
  if (reply.length > 1000) return { error: "Keep the reply under 1000 characters." };
  const r = await commentWithChannel(id);
  if ("error" in r) return { error: r.error };
  try {
    await r.api.replyToComment(r.comment.providerCommentId, r.token, reply);
  } catch (e) {
    return { error: apiError(e) };
  }
  await db.socialComment.update({ where: { id }, data: { status: "replied", replyText: reply, repliedAt: new Date() } });
  refresh();
  return { ok: "Reply posted" };
}

export async function hideComment(id: number, hide: boolean): Promise<FormState> {
  await requireAdmin("instagram.delete");
  const r = await commentWithChannel(id);
  if ("error" in r) return { error: r.error };
  try {
    await r.api.hideComment(r.comment.providerCommentId, r.token, hide);
  } catch (e) {
    return { error: `Instagram refused: ${apiError(e)}` };
  }
  await db.socialComment.update({ where: { id }, data: { status: hide ? "hidden" : r.comment.replyText ? "replied" : "new" } });
  refresh();
  return { ok: hide ? "Comment hidden" : "Comment restored" };
}

export async function deleteComment(id: number): Promise<FormState> {
  await requireAdmin("instagram.delete");
  const r = await commentWithChannel(id);
  if ("error" in r) return { error: r.error };
  try {
    await r.api.deleteComment(r.comment.providerCommentId, r.token);
  } catch (e) {
    return { error: `Instagram refused: ${apiError(e)}` };
  }
  await db.socialComment.update({ where: { id }, data: { status: "deleted" } });
  refresh();
  return { ok: "Comment deleted" };
}

export async function ignoreComment(id: number): Promise<FormState> {
  await requireAdmin("instagram.view");
  await db.socialComment.updateMany({ where: { id, status: "new" }, data: { status: "ignored" } });
  refresh();
  return { ok: "Marked done" };
}

export async function saveProtection(enabled: boolean, hideLinks: boolean, words: string[]): Promise<FormState> {
  await requireAdmin("instagram.edit");
  const clean = [...new Map(words.map((w) => String(w).trim()).filter((w) => w && w.length <= 60).map((w) => [w.toLowerCase(), w])).values()].slice(0, 100);
  await saveSettings({ protection_enabled: Boolean(enabled), protection_hide_links: Boolean(hideLinks), protection_words: clean.join(", ") });
  refresh();
  return { ok: "Comment protection saved" };
}

// ───────────────────────── Inbox ─────────────────────────

async function contactFor(id: number) {
  return db.socialContact.findUnique({ where: { id }, include: { channel: true } });
}

export async function sendInboxReply(contactId: number, text: string): Promise<FormState> {
  const admin = await requireAdmin("instagram.view");
  const c = await contactFor(contactId);
  const body = String(text ?? "").trim();
  if (!c || !body) return undefined;
  if (body.length > 1000) return { error: "Keep the message under 1000 characters." };
  if (!isConnected(c.channel)) return { error: "This channel is not connected." };
  if (!canReply(c)) return { error: "Reply window closed. Instagram allows replies only within 24 hours of the customer's last message." };
  const msg = await staffReply(c, body, admin.name);
  if (c.isDone) await db.socialContact.update({ where: { id: c.id }, data: { isDone: false } });
  refresh();
  return msg.status === "failed" ? { error: `Not sent: ${msg.error ?? "Meta refused the message."}` } : { ok: "Sent" };
}

export async function sendInboxProduct(contactId: number, productId: number): Promise<FormState> {
  await requireAdmin("instagram.view");
  const [c, p] = await Promise.all([contactFor(contactId), db.product.findUnique({ where: { id: Number(productId) || 0 } })]);
  if (!c || !p) return { error: "Pick a product first." };
  if (!canReply(c)) return { error: "Reply window closed." };
  await sendProductCard(c, p);
  refresh();
  return { ok: "Product card sent" };
}

async function updateContact(contactId: number, data: (c: NonNullable<Awaited<ReturnType<typeof contactFor>>>) => Prisma.SocialContactUpdateInput, ok?: string): Promise<FormState> {
  await requireAdmin("instagram.view");
  const c = await contactFor(contactId);
  if (!c) return { error: "Contact not found." };
  await db.socialContact.update({ where: { id: c.id }, data: data(c) });
  refresh();
  return ok ? { ok } : undefined;
}

export async function toggleBot(contactId: number): Promise<FormState> {
  const hours = Math.max(1, Number((await getSettings()).bot_pause_hours) || 12);
  return updateContact(contactId, (c) => ({ botPausedUntil: c.botPausedUntil && c.botPausedUntil > new Date() ? null : new Date(Date.now() + hours * 3_600_000) }));
}

export const toggleStar = async (contactId: number) => updateContact(contactId, (c) => ({ isStarred: !c.isStarred }));
export const toggleDone = async (contactId: number) => updateContact(contactId, (c) => ({ isDone: !c.isDone }));

export async function addTag(contactId: number, tag: string): Promise<FormState> {
  const t = String(tag ?? "").trim().slice(0, 30);
  if (!t) return undefined;
  return updateContact(contactId, (c) => ({ tags: [...new Set([...asList(c.tags), t])].slice(0, 15) }));
}

export const removeTag = async (contactId: number, tag: string) => updateContact(contactId, (c) => ({ tags: asList(c.tags).filter((x) => x !== tag) }));

export async function saveNote(contactId: number, note: string): Promise<FormState> {
  return updateContact(contactId, () => ({ notes: String(note ?? "").trim().slice(0, 2000) || null }), "Note saved");
}

export async function savePhone(contactId: number, phone: string): Promise<FormState> {
  const digits = String(phone ?? "").replace(/\D/g, "").slice(-10);
  if (digits && digits.length !== 10) return { error: "Enter a 10-digit mobile number." };
  const customer = digits ? await db.customer.findUnique({ where: { phone: digits }, select: { id: true } }) : null;
  const r = await updateContact(contactId, () => ({ phone: digits || null, customer: customer ? { connect: { id: customer.id } } : { disconnect: true } }));
  if (r?.error) return r;
  return { ok: customer ? "Linked to a website customer" : "Phone saved" };
}
