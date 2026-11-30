import "server-only";
import { db } from "@/lib/db";
import { normalizePhone } from "./phone";

/** Contacts from a CSV file or from the website's customers. */

const PHONE_HEADERS = ["phone", "mobile", "number", "whatsapp", "phone_number", "mobile_number", "whatsapp_number", "contact"];
const NAME_HEADERS = ["name", "full_name", "customer_name", "first_name"];
const RESERVED = [...PHONE_HEADERS, ...NAME_HEADERS, "country_code", "calling_code", "customer_id"];

export type ImportStats = { created: number; updated: number; invalid: number; duplicates: number; optedIn: number };
export type ImportOptions = { groupIds: number[]; consent: boolean; consentNote: string | null };

const snake = (h: string) =>
  h
    .replace(/^﻿/, "")
    .trim()
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();

/** Minimal RFC 4180 CSV parser (quoted fields, "" escapes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const blank = (): ImportStats => ({ created: 0, updated: 0, invalid: 0, duplicates: 0, optedIn: 0 });

export async function importCsv(text: string, opts: ImportOptions): Promise<ImportStats> {
  const stats = blank();
  const rows = parseCsv(text);
  if (!rows.length) return stats;
  let headers = rows[0].map(snake);
  let body = rows.slice(1);
  // no header row? column 1 is the phone, column 2 the name
  if (!headers.some((h) => PHONE_HEADERS.includes(h))) {
    headers = ["phone", "name"];
    body = rows;
  }
  for (let i = 0; i < body.length; i += 500) await importRows(body.slice(i, i + 500), headers, opts, "csv", stats);
  return stats;
}

/** Website customers with a phone number. Consent stays "unknown" unless the shop confirms. */
export async function importCustomers(opts: ImportOptions): Promise<ImportStats> {
  const stats = blank();
  let cursor = 0;
  for (;;) {
    const batch = await db.customer.findMany({ where: { phone: { not: null }, id: { gt: cursor } }, select: { id: true, name: true, phone: true }, orderBy: { id: "asc" }, take: 500 });
    if (!batch.length) break;
    await importRows(batch.map((c) => [c.phone ?? "", c.name, String(c.id)]), ["phone", "name", "customer_id"], { ...opts, consentNote: opts.consentNote ?? "Website customer" }, "website", stats);
    cursor = batch[batch.length - 1].id;
  }
  return stats;
}

async function importRows(rows: string[][], headers: string[], opts: ImportOptions, source: string, stats: ImportStats) {
  const phoneCol = PHONE_HEADERS.find((h) => headers.includes(h))!;
  const nameCol = NAME_HEADERS.find((h) => headers.includes(h));
  const parsed = new Map<string, { name: string; custom: Record<string, string>; customerId: number | null }>();
  for (const row of rows) {
    const data: Record<string, string> = {};
    headers.forEach((h, i) => (data[h] = String(row[i] ?? "").trim()));
    const phone = normalizePhone(data[phoneCol]);
    if (!phone) {
      stats.invalid++;
      continue;
    }
    if (parsed.has(phone)) {
      stats.duplicates++;
      continue;
    }
    const custom = Object.fromEntries(Object.entries(data).filter(([k, v]) => k && v && !RESERVED.includes(k)).map(([k, v]) => [k, v.slice(0, 255)]));
    parsed.set(phone, { name: nameCol ? (data[nameCol] ?? "").slice(0, 120) : "", custom, customerId: data.customer_id ? Number(data.customer_id) || null : null });
  }
  if (!parsed.size) return;

  const existing = new Map((await db.whatsAppContact.findMany({ where: { phoneE164: { in: [...parsed.keys()] } } })).map((c) => [c.phoneE164, c]));
  const ids: number[] = [];
  for (const [phone, p] of parsed) {
    const ex = existing.get(phone);
    const giveConsent = opts.consent && (!ex || ex.consentStatus === "unknown");
    const consent = giveConsent ? { consentStatus: "opted_in" as const, consentSource: source, consentAt: new Date(), consentNote: opts.consentNote?.slice(0, 500) ?? null } : {};
    if (giveConsent) stats.optedIn++;
    if (ex) {
      const saved = await db.whatsAppContact.update({
        where: { id: ex.id },
        data: {
          ...(p.name && !ex.name && { name: p.name }),
          ...(Object.keys(p.custom).length && { customFields: { ...((ex.customFields as object) ?? {}), ...p.custom } }),
          ...(p.customerId && !ex.customerId && { customerId: p.customerId }),
          ...consent,
        },
      });
      ids.push(saved.id);
      stats.updated++;
    } else {
      const saved = await db.whatsAppContact.create({
        data: { phoneE164: phone, name: p.name || null, customFields: Object.keys(p.custom).length ? p.custom : undefined, customerId: p.customerId, ...consent },
      });
      ids.push(saved.id);
      stats.created++;
    }
  }
  for (const groupId of opts.groupIds) {
    await db.whatsAppGroup.update({ where: { id: groupId }, data: { contacts: { connect: ids.map((id) => ({ id })) } } }).catch(() => {});
  }
}

export const importSummary = (s: ImportStats) =>
  `${s.created} added, ${s.updated} updated${s.invalid ? `, ${s.invalid} invalid numbers skipped` : ""}${s.duplicates ? `, ${s.duplicates} repeated rows skipped` : ""}`;
