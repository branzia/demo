/**
 * Template slots, Cloud API components and text previews. Plain module: the broadcast
 * form uses it in the browser for the live preview.
 */
import { CONTACT_FIELDS, fieldLabel } from "./labels";

type Json = Record<string, unknown>;
export type TemplateLike = { components: unknown; parameterFormat: string };
/** slot key ("body.1", "header.name", "button.0") → how to fill it */
export type Variables = Record<string, { source?: "text" | "field"; value?: string; fallback?: string }>;
export type Slot = { key: string; label: string; kind: string; example: string | null };
export type ContactLike = { name: string | null; phoneE164: string; customFields: unknown };
export type Preview = { header: string | null; media: string | null; body: string; footer: string | null; buttons: string[] };

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

export function component(t: TemplateLike, type: string): Json | null {
  const list = Array.isArray(t.components) ? (t.components as Json[]) : [];
  return list.find((c) => String(c.type ?? "").toUpperCase() === type.toUpperCase()) ?? null;
}

/** placeholder names in order of first appearance */
export function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))];
}

const buttons = (t: TemplateLike) => ((component(t, "BUTTONS")?.buttons as Json[]) ?? []);

/** "image" | "video" | "document" when the template starts with a file; else null */
export function mediaKind(t: TemplateLike | null): string | null {
  const f = String(t ? (component(t, "HEADER")?.format ?? "TEXT") : "TEXT").toUpperCase();
  return ["IMAGE", "VIDEO", "DOCUMENT"].includes(f) ? f.toLowerCase() : null;
}

export function slots(t: TemplateLike): Slot[] {
  const out: Slot[] = [];
  const ex = (c: Json | null, key: string) => (((c?.example as Json) ?? {})[key] as unknown[]) ?? [];
  const header = component(t, "HEADER");
  if (header) {
    const format = String(header.format ?? "TEXT").toUpperCase();
    if (format === "TEXT") {
      const e = ex(header, "header_text");
      placeholders(String(header.text ?? "")).forEach((n, i) => out.push({ key: `header.${n}`, label: `Header {{${n}}}`, kind: "text", example: (e[i] as string) ?? null }));
    } else if (["IMAGE", "VIDEO", "DOCUMENT"].includes(format)) {
      out.push({ key: "header.media", label: `Header ${format.toLowerCase()}`, kind: format.toLowerCase(), example: null });
    }
  }
  const body = component(t, "BODY");
  if (body) {
    const positional = ((ex(body, "body_text")[0] as unknown[]) ?? []) as string[];
    const named = Object.fromEntries((ex(body, "body_text_named_params") as Json[]).map((p) => [String(p.param_name), String(p.example ?? "")]));
    placeholders(String(body.text ?? "")).forEach((n, i) => out.push({ key: `body.${n}`, label: `Body {{${n}}}`, kind: "text", example: named[n] ?? positional[i] ?? null }));
  }
  buttons(t).forEach((b, i) => {
    const type = String(b.type ?? "").toUpperCase();
    const example = Array.isArray(b.example) ? String(b.example[0] ?? "") : b.example ? String(b.example) : null;
    if (type === "URL" && placeholders(String(b.url ?? "")).length) out.push({ key: `button.${i}`, label: `Link ending for “${b.text ?? "button"}”`, kind: "text", example: example || null });
    else if (type === "COPY_CODE") out.push({ key: `button.${i}`, label: "Coupon code", kind: "text", example: example || null });
  });
  return out;
}

export function contactField(c: ContactLike, field: string): string {
  const custom = (c.customFields ?? {}) as Record<string, unknown>;
  if (field === "name") return c.name ?? "";
  if (field === "first_name") return (c.name ?? "").trim().split(/\s+/)[0] ?? "";
  if (field === "phone") return c.phoneE164;
  if (field.startsWith("field:")) return String(custom[field.slice(6)] ?? "");
  return "";
}

function value(key: string, vars: Variables, contact: ContactLike): string {
  const v = vars[key] ?? {};
  let text = (v.source ?? "text") === "field" ? contactField(contact, String(v.value ?? "")) : String(v.value ?? "");
  if (!text.trim()) text = String(v.fallback ?? "");
  // WhatsApp rejects variables with new lines, tabs or runs of spaces
  text = text.replace(/[\r\n\t]/g, " ").replace(/\s{2,}/g, " ").trim();
  return text === "" ? "-" : text.slice(0, 1000);
}

/** Cloud API components for one contact. */
export function buildComponents(t: TemplateLike, vars: Variables, contact: ContactLike, mediaUrl: string | null): Json[] {
  const named = t.parameterFormat === "NAMED";
  const param = (name: string, text: string) => ({ type: "text", text, ...(named && { parameter_name: name }) });
  const out: Json[] = [];
  const header = component(t, "HEADER");
  if (header) {
    const format = String(header.format ?? "TEXT").toUpperCase();
    if (format === "TEXT") {
      const params = placeholders(String(header.text ?? "")).map((n) => param(n, value(`header.${n}`, vars, contact)));
      if (params.length) out.push({ type: "header", parameters: params });
    } else if (["IMAGE", "VIDEO", "DOCUMENT"].includes(format) && mediaUrl) {
      const kind = format.toLowerCase();
      out.push({ type: "header", parameters: [{ type: kind, [kind]: { link: mediaUrl } }] });
    }
  }
  const bodyNames = placeholders(String(component(t, "BODY")?.text ?? ""));
  if (bodyNames.length) out.push({ type: "body", parameters: bodyNames.map((n) => param(n, value(`body.${n}`, vars, contact))) });
  buttons(t).forEach((b, i) => {
    const type = String(b.type ?? "").toUpperCase();
    if (type === "URL" && placeholders(String(b.url ?? "")).length) {
      out.push({ type: "button", sub_type: "url", index: String(i), parameters: [{ type: "text", text: value(`button.${i}`, vars, contact) }] });
    } else if (type === "COPY_CODE") {
      out.push({ type: "button", sub_type: "copy_code", index: String(i), parameters: [{ type: "coupon_code", coupon_code: value(`button.${i}`, vars, contact).slice(0, 15) }] });
    } else if (type === "OTP" && bodyNames.length) {
      out.push({ type: "button", sub_type: "url", index: String(i), parameters: [{ type: "text", text: value(`body.${bodyNames[0]}`, vars, contact) }] });
    }
  });
  return out;
}

/** Text preview. Without a contact, field variables show as [First name]. */
export function preview(t: TemplateLike, vars: Variables, contact: ContactLike | null = null): Preview {
  const fill = (text: string, prefix: string) =>
    text.replace(PLACEHOLDER, (whole, name: string) => {
      const key = `${prefix}.${name}`;
      if (contact) return value(key, vars, contact);
      const v = vars[key] ?? {};
      if ((v.source ?? "text") === "field") return `[${fieldLabel(String(v.value ?? ""))}]`;
      return v.value?.trim() ? v.value : whole;
    });
  const header = component(t, "HEADER");
  const format = String(header?.format ?? "TEXT").toUpperCase();
  return {
    header: header && format === "TEXT" ? fill(String(header.text ?? ""), "header") : null,
    media: header && format !== "TEXT" ? format.toLowerCase() : null,
    body: fill(String(component(t, "BODY")?.text ?? ""), "body"),
    footer: (component(t, "FOOTER")?.text as string) ?? null,
    buttons: buttons(t).map((b) => String(b.text ?? String(b.type ?? "").toLowerCase())),
  };
}

/** labels of slots that still need a value */
export function missing(t: TemplateLike, vars: Variables, mediaPath: string | null): string[] {
  return slots(t)
    .filter((s) => (s.key === "header.media" ? !mediaPath : !String(vars[s.key]?.value ?? "").trim()))
    .map((s) => s.label);
}

export { CONTACT_FIELDS };
