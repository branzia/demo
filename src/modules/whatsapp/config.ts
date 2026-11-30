import "server-only";

/**
 * WhatsApp Cloud API settings. Credentials come from .env; the number is copied into
 * whatsapp_accounts (token encrypted) the first time it is seen.
 *
 *   WHATSAPP_WABA_ID, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN  a permanent System User token
 *                                                                       (whatsapp_business_messaging + _management)
 *   WHATSAPP_APP_SECRET                                                 signs webhooks (X-Hub-Signature-256)
 *   Webhook: {APP_URL}/api/webhooks/meta/whatsapp, verify token META_WEBHOOK_VERIFY_TOKEN, fields: messages,
 *   message_template_status_update, message_template_quality_update, template_category_update,
 *   phone_number_quality_update, account_update.
 *
 * Meta's per-message prices change from time to time: update them here or with the
 * WHATSAPP_RATE_* variables (rupees per delivered message, before GST).
 */

const num = (v: string | undefined, fallback: number) => (v !== undefined && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : fallback);

export const WA = {
  currency: process.env.WHATSAPP_CURRENCY || "INR",
  /** GST on Meta's charges */
  taxPercent: num(process.env.WHATSAPP_TAX_PERCENT, 18),
  rates: {
    marketing: num(process.env.WHATSAPP_RATE_MARKETING, 0.8631),
    utility: num(process.env.WHATSAPP_RATE_UTILITY, 0.115),
    authentication: num(process.env.WHATSAPP_RATE_AUTHENTICATION, 0.115),
  },
  /** messages per second (the Cloud API allows 80 by default) */
  sendRate: num(process.env.WHATSAPP_SEND_RATE, 20),
  /** skip anyone who got the same template within this many hours (0 = off) */
  dedupeHours: num(process.env.WHATSAPP_DEDUPE_HOURS, 24),
  graphVersion: process.env.WHATSAPP_GRAPH_VERSION || "v24.0",
};

export function envCredentials(): { wabaId: string; phoneNumberId: string; token: string } | null {
  const wabaId = process.env.WHATSAPP_WABA_ID?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  return wabaId && phoneNumberId && token ? { wabaId, phoneNumberId, token } : null;
}

export const appSecret = () => process.env.WHATSAPP_APP_SECRET || "";
export const graphUrl = (path: string) => `https://graph.facebook.com/${WA.graphVersion}/${path.replace(/^\/+/, "")}`;
