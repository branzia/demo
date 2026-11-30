/** Labels and badge tones for the WhatsApp screens. Plain module: server and client. */

import type { WhatsAppCampaignStatus, WhatsAppConsent, WhatsAppRecipientStatus } from "@/generated/prisma/enums";

export type Tone = "gray" | "green" | "red" | "amber" | "blue" | "indigo" | "violet" | "brand";

/** "₹1,234.50": pass 4 decimals for per-message rates. */
export function money(amount: number, currency = "INR", decimals = 2): string {
  const symbol = ({ INR: "₹", USD: "$", EUR: "€", GBP: "£" } as Record<string, string>)[currency] ?? `${currency} `;
  return symbol + amount.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export const CONSENT: Record<WhatsAppConsent, { label: string; tone: Tone }> = {
  unknown: { label: "No consent yet", tone: "gray" },
  opted_in: { label: "Opted in", tone: "green" },
  opted_out: { label: "Opted out", tone: "red" },
};

export const CAMPAIGN_STATUS: Record<WhatsAppCampaignStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "gray" },
  scheduled: { label: "Scheduled", tone: "blue" },
  sending: { label: "Sending", tone: "amber" },
  paused: { label: "Paused", tone: "red" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "gray" },
};

export const RECIPIENT_STATUS: Record<WhatsAppRecipientStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "gray" },
  queued: { label: "Queued", tone: "gray" },
  sending: { label: "Sending", tone: "amber" },
  sent: { label: "Sent", tone: "blue" },
  delivered: { label: "Delivered", tone: "green" },
  read: { label: "Read", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  skipped: { label: "Skipped", tone: "gray" },
  unknown: { label: "No confirmation", tone: "amber" },
};

/** draft, scheduled or paused: the audience and message can still change */
export const isEditable = (s: WhatsAppCampaignStatus) => s === "draft" || s === "scheduled" || s === "paused";
export const isFinished = (s: WhatsAppCampaignStatus) => s === "completed" || s === "cancelled";

export const TEMPLATE_CATEGORIES: Record<string, string> = { MARKETING: "Marketing", UTILITY: "Utility", AUTHENTICATION: "Authentication" };
export const categoryLabel = (c: string) => TEMPLATE_CATEGORIES[c] ?? c.charAt(0) + c.slice(1).toLowerCase();
export const categoryTone = (c: string): Tone => (c === "MARKETING" ? "amber" : c === "UTILITY" ? "blue" : "gray");

export function templateStatusLabel(s: string): string {
  if (s === "APPROVED") return "Approved";
  if (["PENDING", "IN_APPEAL", "PENDING_DELETION"].includes(s)) return "In review";
  if (s === "REJECTED") return "Rejected";
  if (s === "PAUSED") return "Paused by WhatsApp";
  if (s === "DISABLED") return "Disabled";
  if (s === "DELETED") return "Deleted";
  const t = s.replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
export const templateStatusTone = (s: string): Tone => (s === "APPROVED" ? "green" : s === "PENDING" || s === "IN_APPEAL" ? "amber" : ["REJECTED", "DISABLED", "PAUSED"].includes(s) ? "red" : "gray");

/** pricing key for the rate table */
export const pricingCategory = (templateCategory: string | null | undefined) => (templateCategory === "UTILITY" ? "utility" : templateCategory === "AUTHENTICATION" ? "authentication" : "marketing");

const TIER_LIMITS: Record<string, number> = { TIER_50: 50, TIER_250: 250, TIER_1K: 1000, TIER_2K: 2000, TIER_10K: 10000, TIER_100K: 100000 };
/** unique people the number may start conversations with per rolling 24 h; null = unlimited / not reported */
export const dailyLimit = (tier: string | null | undefined) => TIER_LIMITS[String(tier ?? "").toUpperCase()] ?? null;
export function dailyLimitLabel(tier: string | null | undefined): string {
  const l = dailyLimit(tier);
  if (l === null) return String(tier ?? "").toUpperCase() === "TIER_UNLIMITED" ? "Unlimited" : "Not reported yet";
  return `${l.toLocaleString("en-IN")} people / 24 h`;
}

export function qualityBadge(rating: string | null | undefined): { label: string; tone: Tone } {
  const r = String(rating ?? "").toUpperCase();
  if (r === "GREEN" || r === "HIGH") return { label: "High", tone: "green" };
  if (r === "YELLOW" || r === "MEDIUM") return { label: "Medium", tone: "amber" };
  if (r === "RED" || r === "LOW") return { label: "Low", tone: "red" };
  return { label: "Not rated yet", tone: "gray" };
}

/** Counters on a campaign row. */
export type CampaignCounts = { recipientsCount: number; sentCount: number; deliveredCount: number; readCount: number; failedCount: number; skippedCount: number };
export const acceptedCount = (c: CampaignCounts) => c.sentCount + c.deliveredCount + c.readCount;
export function deliveryRate(c: CampaignCounts): number | null {
  const attempted = acceptedCount(c) + c.failedCount;
  return attempted > 0 ? Math.round(((c.deliveredCount + c.readCount) / attempted) * 1000) / 10 : null;
}
export function progressPercent(c: CampaignCounts): number {
  if (!c.recipientsCount) return 0;
  return Math.min(100, Math.floor(((acceptedCount(c) + c.failedCount + c.skippedCount) / c.recipientsCount) * 100));
}
export const withTax = (amount: number, taxPercent: number) => Math.round(amount * (1 + taxPercent / 100) * 100) / 100;

/** Contact details a template variable can be filled from (custom fields are added as "field:key"). */
export const CONTACT_FIELDS: Record<string, string> = { name: "Full name", first_name: "First name", phone: "Phone number" };
export const headline = (key: string) => key.replace(/[_-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
export const fieldLabel = (f: string) => CONTACT_FIELDS[f] ?? (f.startsWith("field:") ? headline(f.slice(6)) : "Contact field");
