import type { Settings } from "@/modules/settings/defaults";

/** Non-empty trimmed lines of a textarea setting. */
export function lines(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** "Title | text" lines → pairs. A line without "|" gives an empty second part. */
export function pairs(text: string | null | undefined): [string, string][] {
  return lines(text).map((l) => {
    const i = l.indexOf("|");
    return i === -1 ? [l, ""] : [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  });
}

/** Paragraphs separated by blank lines. */
export function paragraphs(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Digits only, for wa.me links. */
export function waNumber(s: Pick<Settings, "whatsapp" | "mobile">): string {
  return (s.whatsapp || s.mobile).replace(/\D/g, "");
}

export function waLink(s: Pick<Settings, "whatsapp" | "mobile">, text?: string): string {
  const base = `https://wa.me/${waNumber(s)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function telLink(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function youtubeIds(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => /^[\w-]{6,20}$/.test(v));
}

export const POLICY_KINDS = ["shipping", "refund", "privacy", "terms"] as const;
export type PolicyKind = (typeof POLICY_KINDS)[number];
