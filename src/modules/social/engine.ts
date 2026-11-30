import "server-only";
import { db } from "@/lib/db";
import type { Automation, AutomationRule, Product, SocialChannel, SocialComment, SocialContact, SocialMessage } from "@/generated/prisma/client";
import { getSettings } from "@/modules/settings/service";
import type { Settings } from "@/modules/settings/defaults";
import { formatInr } from "@/modules/catalog/pricing";
import { absUrl, appUrl } from "@/modules/notifications/mail-layout";
import { emit } from "@/modules/notifications/events";
import { channelToken, connectedChannel } from "./channels";
import { botPaused, handleApiError, sendCard, sendText } from "./inbox";
import { firstMatch, matches } from "./keywords";
import { metaApi, SOURCES, type QuickReply, type Source } from "./meta-api";

/**
 * Runs comment and DM automations.
 *
 * Comment: [protection] → the post's own automation, else the all-posts one → its first matching
 *          rule → public reply (a random variation) and/or a private DM (+ product) → optional quote lead.
 * DM:      opt-out → chat-menu tap → bot paused? → matching DM auto reply (text + product card)
 *          → welcome for first-time chats → "Any message" fallback.
 *
 * Every trigger is claimed once in automation_runs (unique trigger id), so a webhook Meta
 * delivers twice never replies twice.
 */

export type ChatMenuItem = { title: string; reply?: string; productId?: number | null; handover?: boolean; payload?: string };

const first = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter((s) => s.trim()) : []);

function fill(s: Settings, text: string, vars: { name?: string; keyword?: string }): string {
  return text
    .replace(/\{name\}/g, vars.name ?? "")
    .replace(/\{(shop_name|shop)\}/g, s.store_name)
    .replace(/\{keyword\}/g, vars.keyword ?? "")
    .replace(/\{phone\}/g, s.mobile)
    .replace(/\{website\}/g, appUrl())
    .replace(/ +([,!.])/g, "$1")
    .trim();
}

const productUrl = (p: Pick<Product, "slug">) => absUrl(`/p/${encodeURIComponent(p.slug)}`);
const waLink = (s: Settings, text: string) => `https://wa.me/${s.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

async function claim(type: "comment" | "message", triggerId: string, automationId: number | null, ruleId: number | null = null, contactId: number | null = null) {
  try {
    return await db.automationRun.create({ data: { triggerType: type, triggerId: triggerId.slice(0, 191), automationId, ruleId, contactId, status: "running" } });
  } catch {
    return null; // already handled
  }
}

async function finish(runId: number, automationId: number | null, status: "done" | "failed", actions: string[], error?: string) {
  await db.automationRun.update({ where: { id: runId }, data: { status, actions, error: error?.slice(0, 990) ?? null } });
  if (automationId && status === "done") await db.automation.update({ where: { id: automationId }, data: { runsCount: { increment: 1 }, lastRunAt: new Date() } });
}

const alreadyGot = async (automationId: number, contactId: number | null) =>
  Boolean(contactId && (await db.automationRun.findFirst({ where: { automationId, contactId, status: "done" }, select: { id: true } })));

/** Does a DM automation (or a comment automation with no post) apply to this channel? */
function appliesTo(a: Automation & { media?: { channel: { source: string } } | null }, source: string) {
  if (a.trigger === "comment" && a.media) return a.media.channel.source === source;
  return a.channel === "both" || a.channel === source;
}

async function createQuote(channel: SocialChannel, contact: SocialContact | null, product: Product | null, subject: string, details: string) {
  if (contact && (await db.quoteRequest.findFirst({ where: { socialContactId: contact.id, createdAt: { gt: new Date(Date.now() - 86_400_000) } }, select: { id: true } }))) return;
  const q = await db.quoteRequest.create({
    data: {
      name: (contact?.name || (contact?.username ? `@${contact.username}` : null) || "Social lead").slice(0, 120),
      phone: contact?.phone ?? null,
      productId: product?.id ?? null,
      categoryId: product?.categoryId ?? null,
      subject: (product?.name ?? subject).slice(0, 191),
      details: details.slice(0, 2000),
      status: "new",
      source: channel.source,
      socialContactId: contact?.id ?? null,
    },
  });
  await emit({ type: "quote.new", quoteId: q.id });
}

// ───────────────────────── Comments ─────────────────────────

/** Hide comments with blocked words (and optionally links). True when hidden. */
async function protect(s: Settings, channel: SocialChannel, comment: SocialComment): Promise<boolean> {
  if (!s.protection_enabled) return false;
  const words = s.protection_words.split(/[\n,]+/).map((w) => w.trim()).filter(Boolean);
  const hit = words.length > 0 && matches(comment.text, words);
  const link = s.protection_hide_links && /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|net|xyz|link|ly|shop|online)\b)/i.test(comment.text ?? "");
  if (!hit && !link) return false;
  try {
    await metaApi(channel.source as Source).hideComment(comment.providerCommentId, channelToken(channel) ?? "", true);
    await db.socialComment.update({ where: { id: comment.id }, data: { status: "hidden" } });
    await db.automationRun.create({ data: { triggerType: "comment", triggerId: comment.providerCommentId, status: "done", actions: ["hidden"], contactId: comment.contactId } }).catch(() => {});
  } catch (e) {
    await handleApiError(channel, e);
  }
  return true;
}

type RuleWithProduct = AutomationRule & { product: Product | null };

/** Post-specific automation first, then the "all posts" one. Within one, the first matching keyword rule wins, else its fallback. */
async function findCommentRule(source: string, comment: SocialComment) {
  const media = comment.providerMediaId ? await db.socialMedia.findUnique({ where: { providerMediaId: comment.providerMediaId }, select: { id: true } }) : null;
  const automations = await db.automation.findMany({
    where: { status: "active", trigger: "comment", OR: [{ mediaId: null }, { mediaId: media?.id ?? -1 }] },
    include: { rules: { where: { enabled: true }, orderBy: [{ position: "asc" }, { id: "asc" }], include: { product: true } }, media: { include: { channel: { select: { source: true } } } } },
    orderBy: [{ priority: "desc" }, { id: "asc" }],
  });
  automations.sort((a, b) => Number(a.mediaId === null) - Number(b.mediaId === null)); // post-specific first

  for (const a of automations) {
    if (!appliesTo(a, source)) continue;
    let hit: [RuleWithProduct, string] | null = null;
    for (const r of a.rules.filter((r) => !r.matchAny)) {
      const kw = firstMatch(comment.text, r.keywords);
      if (kw !== null) {
        hit = [r, kw];
        break;
      }
    }
    const fallback = a.rules.find((r) => r.matchAny);
    hit ??= fallback ? [fallback, ""] : null;
    if (!hit) continue;
    if (a.oncePerUser && (await alreadyGot(a.id, comment.contactId))) return null; // this person already got it
    return { automation: a, rule: hit[0], keyword: hit[1] };
  }
  return null;
}

function composeDm(s: Settings, message: string | null, product: Product | null, vars: { name?: string; keyword?: string }) {
  const parts: string[] = [];
  if (message?.trim()) parts.push(fill(s, message, vars));
  if (product) {
    const price = product.isQuote || product.minPrice === null ? null : Number(product.minPrice);
    parts.push(`🛍 ${product.name}${price ? ` · from ${formatInr(price)}` : ""}\n👉 ${productUrl(product)}`);
  }
  return parts.join("\n\n").trim();
}

export async function handleComment(commentId: number) {
  const comment = await db.socialComment.findUnique({ where: { id: commentId }, include: { channel: true, contact: true } });
  if (!comment) return;
  const { channel, contact } = comment;
  const s = await getSettings();
  if (await protect(s, channel, comment)) return;
  if (!s.automation_enabled) return;

  const match = await findCommentRule(channel.source, comment);
  if (!match) return;
  const { automation, rule, keyword } = match;
  const run = await claim("comment", comment.providerCommentId, automation.id, rule.id, comment.contactId);
  if (!run) return;

  const api = metaApi(channel.source as Source);
  const token = channelToken(channel) ?? "";
  const vars = { name: first(contact?.name) || comment.fromName || "", keyword };
  const actions: string[] = [];
  try {
    const replies = rule.publicReplyEnabled ? list(rule.publicReplies) : [];
    if (replies.length) {
      const reply = fill(s, replies[Math.floor(Math.random() * replies.length)], vars);
      await api.replyToComment(comment.providerCommentId, token, reply);
      await db.socialComment.update({ where: { id: comment.id }, data: { status: "replied", replyText: reply, repliedAt: new Date() } });
      actions.push("public_reply");
    }

    const dm = rule.dmEnabled ? composeDm(s, rule.dmMessage, rule.product, vars) : "";
    if (dm) {
      await api.privateReply(channel.providerAccountId ?? "", token, comment.providerCommentId, dm);
      await db.socialComment.update({ where: { id: comment.id }, data: { dmSent: true, status: "replied", repliedAt: new Date() } });
      if (contact) {
        await db.socialMessage.create({ data: { contactId: contact.id, direction: "out", text: dm, sentBy: "bot", status: "sent", payload: { privateReplyTo: comment.providerCommentId } } });
        await db.socialContact.update({ where: { id: contact.id }, data: { lastMessageAt: new Date(), lastMessagePreview: `🤖 ${dm}`.slice(0, 190) } });
      }
      actions.push("private_reply");
    }

    if (rule.createQuote) {
      await createQuote(channel, contact, rule.product, rule.name || automation.name, `Comment: ${comment.text ?? ""}`);
      actions.push("quote");
    }
    await finish(run.id, automation.id, "done", actions);
  } catch (e) {
    await handleApiError(channel, e);
    await finish(run.id, automation.id, "failed", actions, (e as Error).message);
  }
}

// ───────────────────────── Direct messages ─────────────────────────

export function menuItems(s: Settings): ChatMenuItem[] {
  return (Array.isArray(s.chat_menu) ? (s.chat_menu as ChatMenuItem[]) : []).filter((i) => i?.title?.trim());
}

export const menuQuickReplies = (s: Settings): QuickReply[] => menuItems(s).map((i, k) => ({ title: i.title, payload: `MENU_${k}` }));

/** Push the menu to Meta as ice breakers (max 4) on every connected channel. */
export async function syncIceBreakers(): Promise<Record<string, string>> {
  const s = await getSettings();
  const starters = menuItems(s)
    .slice(0, 4)
    .map((i, k) => ({ question: i.title.slice(0, 80), payload: `MENU_${k}` }));
  const result: Record<string, string> = {};
  for (const src of SOURCES) {
    const ch = await connectedChannel(src);
    if (!ch) continue;
    try {
      await metaApi(src).setIceBreakers(channelToken(ch)!, starters);
      result[src] = "ok";
    } catch (e) {
      result[src] = (e as Error).message;
    }
  }
  return result;
}

export async function sendProductCard(contact: SocialContact, p: Product) {
  const s = await getSettings();
  const price = p.isQuote || p.minPrice === null ? null : Number(p.minPrice);
  const buttons = [{ type: "web_url" as const, url: productUrl(p), title: price ? "Order now" : "Get a quote" }];
  if (s.whatsapp) buttons.push({ type: "web_url", url: waLink(s, `Hi, I am interested in ${p.name}`), title: "WhatsApp us" });
  await sendCard(contact, { title: p.name, subtitle: price ? `From ${formatInr(price)}` : "Price on request · tap Get a quote", imageUrl: p.image ? absUrl(p.image) : null, buttons });
}

async function answerMenu(s: Settings, contact: SocialContact, index: number) {
  const item = menuItems(s)[index];
  if (!item) return;
  if (item.reply?.trim()) await sendText(contact, fill(s, item.reply, { name: first(contact.name) }));
  if (item.productId) {
    const p = await db.product.findUnique({ where: { id: Number(item.productId) } });
    if (p) await sendProductCard(contact, p);
  }
  if (item.handover) await db.socialContact.update({ where: { id: contact.id }, data: { botPausedUntil: new Date(Date.now() + (Number(s.bot_pause_hours) || 12) * 3_600_000) } });
}

async function runDmAutomation(s: Settings, a: Automation & { product: Product | null }, contact: SocialContact & { channel: SocialChannel }, mid: string, text: string, keyword: string) {
  if (a.oncePerUser && (await alreadyGot(a.id, contact.id))) return;
  const run = await claim("message", mid, a.id, null, contact.id);
  if (!run) return;
  const actions: string[] = [];
  if (a.dmMessage?.trim()) {
    await sendText(contact, fill(s, a.dmMessage, { name: first(contact.name), keyword }));
    actions.push("text");
  }
  if (a.product) {
    await sendProductCard(contact, a.product);
    actions.push("product_card");
  }
  if (a.createQuote) {
    await createQuote(contact.channel, contact, a.product, a.name, `DM: ${text}`);
    actions.push("quote");
  }
  await finish(run.id, a.id, "done", actions);
}

export async function handleMessage(messageId: number, quickReplyPayload?: string | null) {
  const message: (SocialMessage & { contact: SocialContact & { channel: SocialChannel } }) | null = await db.socialMessage.findUnique({
    where: { id: messageId },
    include: { contact: { include: { channel: true } } },
  });
  if (!message) return;
  let contact = message.contact;
  const s = await getSettings();
  const text = String(quickReplyPayload || message.text || "").trim();
  const upper = text.toUpperCase();
  const mid = message.mid || `msg${message.id}`;

  // Opt-out / opt-in
  if (upper === "STOP" || upper === "UNSUBSCRIBE") {
    await db.socialContact.update({ where: { id: contact.id }, data: { optedOut: true } });
    await sendText(contact, "You will not receive automatic messages from us anymore. Reply START to turn them back on.");
    return;
  }
  if (upper === "START" && contact.optedOut) {
    contact = await db.socialContact.update({ where: { id: contact.id }, data: { optedOut: false }, include: { channel: true } });
    await sendText(contact, "Welcome back! Automatic replies are on again.");
    return;
  }
  if (!s.automation_enabled || contact.optedOut) return;

  // Chat menu / ice breaker tap
  const menu = /^MENU_(\d+)$/.exec(text);
  if (menu) {
    if (await claim("message", mid, null)) await answerMenu(s, contact, Number(menu[1]));
    return;
  }
  if (botPaused(contact)) return;

  const automations = (
    await db.automation.findMany({ where: { status: "active", trigger: "dm" }, include: { product: true }, orderBy: [{ priority: "desc" }, { id: "asc" }] })
  ).filter((a) => appliesTo(a, contact.channel.source));

  const hit = automations.find((a) => !a.matchAny && matches(text, a.keywords));
  if (hit) {
    await runDmAutomation(s, hit, contact, mid, text, firstMatch(text, hit.keywords) ?? "");
    return;
  }

  // Welcome for a brand-new conversation
  const inbound = await db.socialMessage.count({ where: { contactId: contact.id, direction: "in" } });
  if (inbound === 1 && s.welcome_enabled && s.welcome_message.trim()) {
    if (await claim("message", mid, null)) await sendText(contact, fill(s, s.welcome_message, { name: first(contact.name) }), "bot", menuQuickReplies(s));
    return;
  }

  // "Any message" fallback: at most once every 6 hours per person, so a chat never feels like a loop.
  const fallback = automations.find((a) => a.matchAny);
  if (fallback) {
    const recentOut = await db.socialMessage.findFirst({ where: { contactId: contact.id, direction: "out", createdAt: { gt: new Date(Date.now() - 6 * 3_600_000) } }, select: { id: true } });
    if (!recentOut) await runDmAutomation(s, fallback, contact, mid, text, "");
  }
}
