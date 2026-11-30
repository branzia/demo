import * as z from "zod";

/**
 * What the comment-automation and DM-auto-reply builders send to the server, plus the
 * "can it go live?" checks. Plain module (no server-only) so the builders show the same
 * blockers the server enforces.
 */

const text = (max: number) => z.string().max(max).transform((s) => s.trim());
const keywordList = z.array(z.string().trim().toLowerCase().min(1).max(50)).max(60).transform((l) => [...new Set(l)]);
const productId = z.coerce.number().int().positive().nullable().catch(null);

export const RuleInput = z.object({
  id: z.number().int().positive().nullable(),
  name: text(191),
  keywords: keywordList,
  publicReplyEnabled: z.boolean(),
  publicReplies: z.array(z.string().max(1000)).max(5),
  dmEnabled: z.boolean(),
  dmMessage: text(1000),
  productId,
  createQuote: z.boolean(),
  enabled: z.boolean(),
});
export type RuleInput = z.output<typeof RuleInput>;

export const CommentAutomationInput = z.object({
  automationId: z.number().int().positive().nullable(),
  scope: z.enum(["specific_media", "all_media"]),
  mediaId: z.number().int().positive().nullable(),
  oncePerUser: z.boolean(),
  rules: z.array(RuleInput).max(25),
  fallback: RuleInput.nullable(),
});
export type CommentAutomationInput = z.output<typeof CommentAutomationInput>;

export const DmAutomationInput = z.object({
  automationId: z.number().int().positive().nullable(),
  name: text(191),
  triggerMode: z.enum(["keywords", "any"]),
  keywords: keywordList,
  message: text(1000),
  productId,
  createQuote: z.boolean(),
  oncePerUser: z.boolean(),
  channel: z.enum(["both", "instagram", "facebook"]),
});
export type DmAutomationInput = z.output<typeof DmAutomationInput>;

export const ChatMenuInput = z.object({
  welcomeEnabled: z.boolean(),
  welcomeMessage: text(1000),
  pauseHours: z.coerce.number().int().min(0).max(720),
  items: z
    .array(z.object({ title: text(20), reply: text(1000), productId, handover: z.boolean() }))
    .max(13),
});
export type ChatMenuInput = z.output<typeof ChatMenuInput>;

/** Split "price, rate\ncost" into clean lower-case keywords. */
export const splitWords = (s: string) =>
  s
    .split(/[,\n]+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w && w.length <= 50);

export function ruleProblems(r: RuleInput, label: string, fallback: boolean): string[] {
  if (!r.enabled) return [];
  const p: string[] = [];
  if (!fallback && r.keywords.length === 0) p.push(`${label}: add at least one keyword.`);
  if (!r.publicReplyEnabled && !r.dmEnabled) p.push(`${label}: turn on a public reply or a DM.`);
  if (r.publicReplyEnabled && !r.publicReplies.some((t) => t.trim())) p.push(`${label}: write the public reply.`);
  if (r.dmEnabled && !r.dmMessage.trim() && !r.productId) p.push(`${label}: write the DM or attach a product.`);
  return p;
}

export function commentBlockers(rules: RuleInput[], fallback: RuleInput | null): string[] {
  const p = rules.flatMap((r, i) => ruleProblems(r, r.name.trim() || `Rule ${i + 1}`, false));
  if (fallback) p.push(...ruleProblems(fallback, "Any Comment", true));
  const enabled = rules.filter((r) => r.enabled).length + (fallback?.enabled ? 1 : 0);
  if (enabled === 0) p.push("Add at least one enabled rule.");
  return p;
}

export function dmBlockers(d: Pick<DmAutomationInput, "triggerMode" | "keywords" | "message" | "productId">, otherAnyExists: boolean): string[] {
  const p: string[] = [];
  if (d.triggerMode === "keywords" && d.keywords.length === 0) p.push("Add at least one keyword.");
  if (!d.message.trim() && !d.productId) p.push("Write the reply or attach a product.");
  if (d.triggerMode === "any" && otherAnyExists) p.push('An "Any message" reply already exists. Edit that one instead.');
  return p;
}

/** Placeholders the engine fills in at send time, for the live previews. */
export function previewFill(t: string, v: { shop: string; phone: string; website: string; keyword?: string }) {
  return t
    .replace(/\{name\}/g, "Priya")
    .replace(/\{(shop_name|shop)\}/g, v.shop)
    .replace(/\{keyword\}/g, v.keyword ?? "")
    .replace(/\{phone\}/g, v.phone)
    .replace(/\{website\}/g, v.website);
}
