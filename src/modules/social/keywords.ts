/**
 * Keyword matching for comment and DM automations. Customers often mix languages and
 * transliterate ("evlo", "kitna", "vilai enna"), so matching is case-insensitive,
 * Unicode-aware and tolerant of punctuation and repeated letters ("priceeee").
 *
 * A keyword matches when it appears as a whole word or phrase. Scripts without reliable
 * word boundaries (Tamil, Devanagari and other Indic scripts) match as substrings.
 */

/** Ready-made keyword groups the admin can add in one click. */
export const KEYWORD_PRESETS: Record<string, { label: string; keywords: string[] }> = {
  price: { label: "Price / rate", keywords: ["price", "rate", "cost", "how much", "charges", "mrp", "evlo", "evalo", "vilai", "rate enna", "kitna", "kitne", "kimat", "விலை", "எவ்வளவு", "कितना", "कीमत"] },
  order: { label: "How to order", keywords: ["order", "buy", "purchase", "need", "want", "how to order", "venum", "vendum", "chahiye", "ஆர்டர்", "வேண்டும்", "चाहिए"] },
  stock: { label: "Available / in stock", keywords: ["available", "availability", "in stock", "stock", "size", "sizes", "colour", "color", "irukka", "hai kya", "இருக்கா", "है क्या"] },
  delivery: { label: "Delivery / courier", keywords: ["delivery", "deliver", "courier", "shipping", "cod", "cash on delivery", "send", "anupuvingala", "டெலிவரி", "कूरियर", "डिलीवरी"] },
  location: { label: "Location / address", keywords: ["location", "address", "where", "shop", "store", "enga", "kadai", "kahan", "map", "முகவரி", "எங்கே", "कहाँ"] },
  details: { label: "Details / info", keywords: ["details", "detail", "info", "information", "dm", "interested", "link", "vivaram", "விவரம்", "जानकारी"] },
  contact: { label: "Phone / contact", keywords: ["number", "contact", "phone", "call", "whatsapp", "mobile", "நம்பர்", "नंबर"] },
};

const INDIC = /[ऀ-෿]/u;

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ") // punctuation → space
    .replace(/([a-z])\1{2,}/g, "$1$1") // "priceeee" → "pricee"
    .replace(/\s+/gu, " ")
    .trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The first keyword found in the text, or null. */
export function firstMatch(text: string | null | undefined, keywords: unknown): string | null {
  const hay = ` ${normalize(String(text ?? ""))} `;
  if (!hay.trim()) return null;
  for (const raw of Array.isArray(keywords) ? keywords : []) {
    const kw = String(raw ?? "");
    const needle = normalize(kw);
    if (!needle) continue;
    if (INDIC.test(needle)) {
      if (hay.includes(needle)) return kw;
      continue;
    }
    // whole word / phrase; allow a doubled trailing letter ("pricee")
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escape(needle)}+(?![\\p{L}\\p{N}])`, "u").test(hay)) return kw;
  }
  return null;
}

export const matches = (text: string | null | undefined, keywords: unknown) => firstMatch(text, keywords) !== null;

/** "price, rate\nevlo" → ["price", "rate", "evlo"] */
export function splitKeywords(text: string): string[] {
  return [...new Set(text.split(/[\n,]+/).map((k) => k.trim()).filter(Boolean))].slice(0, 100);
}
