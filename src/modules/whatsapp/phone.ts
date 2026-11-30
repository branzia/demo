/** Indian mobile numbers (broadcasts are India-only). Plain module: also used by client forms. */

/** "+919876543210" from "98765 43210", "+91 98765-43210", "09876543210"…; null when it isn't an Indian mobile. */
export function normalizePhone(input: string | null | undefined): string | null {
  let digits = String(input ?? "").replace(/\D/g, "");
  if (digits.startsWith("0091")) digits = digits.slice(4);
  else if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** Indian mobile from a WhatsApp id (digits with country code), or null for any other country. */
export function fromWhatsAppId(waId: string): string | null {
  const digits = waId.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? normalizePhone(digits) : null;
}

/** "+91 98765 43210" */
export function formatPhone(e164: string): string {
  const local = e164.slice(3);
  return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
}
