import "server-only";
import { db } from "@/lib/db";
import type { Automation, AutomationRule, SocialChannel } from "@/generated/prisma/client";
import { channelMeta, isConnected } from "./channels";

/** Lookups shared by the Instagram & Facebook admin pages (the original panel's InteractsWithChannels). */

export const SOURCE_LABELS = { instagram: "Instagram", facebook: "Facebook" } as const;
export const sourceLabel = (s: string) => SOURCE_LABELS[s as keyof typeof SOURCE_LABELS] ?? s;

/** Connected channels, Instagram first. */
export async function connectedChannels(): Promise<SocialChannel[]> {
  const rows = await db.socialChannel.findMany({ where: { status: "connected", accessToken: { not: null } } });
  return rows.filter(isConnected).sort((a, b) => Number(b.source === "instagram") - Number(a.source === "instagram"));
}

/** Has any channel ever been connected? History stays visible after a disconnect. */
export const anyChannel = async () => (await db.socialChannel.count()) > 0;

export const channelHandle = (c: SocialChannel) => (c.username ? `@${c.username}` : c.name || sourceLabel(c.source));
export const channelPicture = (c: SocialChannel) => channelMeta(c).picture ?? null;
export const channelProfileUrl = (c: SocialChannel) =>
  c.source === "instagram" ? `https://instagram.com/${c.username ?? ""}` : `https://facebook.com/${c.providerAccountId ?? ""}`;

/** The "Any post or reel" comment automation, if one exists (a live one first). */
export async function allMediaAutomation() {
  const rows = await db.automation.findMany({ where: { trigger: "comment", mediaId: null }, include: { rules: { orderBy: [{ position: "asc" }, { id: "asc" }] } }, orderBy: { id: "asc" } });
  return rows.find((a) => a.status === "active") ?? rows[0] ?? null;
}

/**
 * The automation covering each post: its own live one, else a live "all posts" one,
 * else its own draft / paused one. Keyed by media id.
 */
export async function automationsByMediaId(mediaIds: number[]): Promise<Map<number, Automation>> {
  const [own, all] = await Promise.all([
    db.automation.findMany({ where: { trigger: "comment", mediaId: { in: mediaIds } } }),
    allMediaAutomation(),
  ]);
  const allLive = all?.status === "active" ? all : null;
  const out = new Map<number, Automation>();
  for (const id of mediaIds) {
    const mine = own.find((a) => a.mediaId === id);
    const pick = (mine?.status === "active" ? mine : null) ?? allLive ?? mine;
    if (pick) out.set(id, pick);
  }
  return out;
}

export const statusLabel = (s: string) => (s === "active" ? "Active" : s === "paused" ? "Paused" : "Draft");

export const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter((s) => s.trim()) : []);

/** Can this rule ever answer? (a keyword or fallback, plus a reply or a DM) */
export function ruleReady(r: Pick<AutomationRule, "matchAny" | "keywords" | "publicReplyEnabled" | "publicReplies" | "dmEnabled" | "dmMessage" | "productId">) {
  const respond = (r.publicReplyEnabled && asList(r.publicReplies).length > 0) || (r.dmEnabled && (Boolean(r.dmMessage?.trim()) || Boolean(r.productId)));
  return respond && (r.matchAny || asList(r.keywords).length > 0);
}

const limit = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}...` : t);

/** "2 rules · price, rate" / "DM contains: price, rate" summary for list pages. */
export function triggerLabel(a: Automation & { rules?: AutomationRule[] }) {
  if (a.trigger === "dm") return a.matchAny ? "Any message" : `DM contains: ${limit(asList(a.keywords).join(", "), 60)}`;
  const rules = a.rules ?? [];
  const kws = [...new Set(rules.flatMap((r) => asList(r.keywords)))];
  return `${rules.length} ${rules.length === 1 ? "rule" : "rules"}${kws.length ? ` · ${limit(kws.join(", "), 60)}` : ""}`;
}

export const shortCaption = (caption: string | null | undefined, n: number) => {
  const c = (caption ?? "").replace(/\s+/g, " ").trim();
  if (!c) return "No caption";
  return c.length > n ? `${c.slice(0, n - 1)}…` : c;
};
