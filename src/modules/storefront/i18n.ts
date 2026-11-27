import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSettings } from "@/modules/settings/service";
import { DICTIONARIES, en, type MessageKey, type Messages } from "./messages";

export const LANG_COOKIE = "bz_lang";

export type Translator = ((key: MessageKey, vars?: Record<string, string | number>) => string) & {
  /** current language code, e.g. "en" or "ta" */
  locale: string;
  /** true when showing the second language */
  alt: boolean;
  messages: Messages;
};

/** Fill ":name" placeholders. */
export function fill(text: string, vars?: Record<string, string | number>) {
  return vars ? text.replace(/:(\w+)/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

/**
 * The visitor's language: the second language when it is switched on in
 * Settings and the visitor picked it (cookie), otherwise English.
 */
export const getLocale = cache(async (): Promise<{ locale: string; alt: boolean; enabled: boolean; code: string; label: string }> => {
  const s = await getSettings();
  const code = s.second_language_code.trim().toLowerCase() || "ta";
  const enabled = s.second_language_enabled;
  const alt = enabled && (await cookies()).get(LANG_COOKIE)?.value === code;
  return { locale: alt ? code : "en", alt, enabled, code, label: s.second_language_label || code };
});

export const getTranslator = cache(async (): Promise<Translator> => {
  const { locale, alt } = await getLocale();
  const messages = { ...en, ...(alt ? DICTIONARIES[locale] : {}) } as Messages;
  const t = ((key, vars) => fill(messages[key] ?? key, vars)) as Translator;
  t.locale = locale;
  t.alt = alt;
  t.messages = messages;
  return t;
});

/**
 * The same text in the language that is NOT showing (English ⇄ second language),
 * or null when the second language is off or has no translation for it.
 */
export const getOtherTranslator = cache(async (): Promise<(key: MessageKey) => string | null> => {
  const { alt, enabled, code } = await getLocale();
  const other = DICTIONARIES[code];
  if (!enabled || !other) return () => null;
  return (key) => (alt ? en[key] : (other[key] ?? null));
});

/** Pick some messages to hand to a client component. */
export function pick<K extends MessageKey>(t: Translator, keys: readonly K[]): Pick<Messages, K> {
  return Object.fromEntries(keys.map((k) => [k, t.messages[k]])) as Pick<Messages, K>;
}
