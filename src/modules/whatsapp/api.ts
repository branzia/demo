import "server-only";
import { graphUrl } from "./config";

/** WhatsApp Cloud API calls. The demo account's token ("demo-token") never leaves the server. */

export const DEMO_TOKEN = "demo-token";

/** Temporary: try this recipient again later. */
const RETRYABLE = [1, 2, 4, 80007, 130429, 131000, 131016, 131056, 133004];
/** Problems with the account, token or template: every remaining message would fail the same way. */
const PAUSES_CAMPAIGN = [10, 100, 190, 200, 368, 131008, 131031, 131042, 131048, 131053, 132000, 132001, 132005, 132007, 132012, 132015, 132016, 132068, 132069];

export class WhatsAppApiError extends Error {
  constructor(
    message: string,
    public readonly code = 0,
    public readonly httpStatus = 0,
    /** a read timeout: the message may have been sent */
    public readonly ambiguous = false,
    /** couldn't connect at all: nothing was sent */
    public readonly connectionFailed = false,
  ) {
    super(message);
  }
  get errorCode(): string {
    return this.code ? String(this.code) : this.ambiguous ? "timeout" : this.connectionFailed ? "network" : String(this.httpStatus || "");
  }
  get isAuthError() {
    return this.code === 190 || this.httpStatus === 401;
  }
  get isRetryable() {
    if (this.ambiguous) return false;
    return this.connectionFailed || RETRYABLE.includes(this.code) || ([429, 500, 502, 503, 504].includes(this.httpStatus) && !PAUSES_CAMPAIGN.includes(this.code));
  }
  /** turned off marketing messages from this business in WhatsApp */
  get isOptOut() {
    return this.code === 131050;
  }
  /** not on WhatsApp / can't receive messages */
  get isUndeliverable() {
    return this.code === 131026;
  }
  get pausesCampaign() {
    return PAUSES_CAMPAIGN.includes(this.code) || this.isAuthError;
  }
  get friendly() {
    return describeError(this.errorCode, this.ambiguous);
  }
}

/** Plain-language reason for the admin screens (no codes or raw API text). */
export function describeError(code: string | null | undefined, ambiguous = false): string {
  if (ambiguous || code === "timeout") return "No confirmation from WhatsApp: it may have been delivered";
  const map: Record<number, string> = {
    131026: "Not on WhatsApp or can’t receive messages",
    131050: "Turned off marketing messages from you",
    131049: "WhatsApp limited marketing messages to this person",
    131047: "Needs a template message (24-hour window closed)",
    131051: "Message type not supported",
    131052: "Media couldn’t be loaded",
    131053: "Media couldn’t be loaded",
    130429: "Sending too fast: retried later",
    80007: "Sending too fast: retried later",
    4: "Sending too fast: retried later",
    131056: "Too many messages to this person: retried later",
    131048: "Paused by WhatsApp: too many messages marked as spam",
    131042: "There is a payment problem on the WhatsApp account",
    131031: "The WhatsApp account is locked",
    368: "Blocked for a WhatsApp policy issue",
    190: "The WhatsApp connection expired",
    10: "The WhatsApp connection is missing a permission",
    200: "The WhatsApp connection is missing a permission",
    131008: "A message variable is missing or not valid",
    132000: "A message variable is missing or not valid",
    132012: "A message variable is missing or not valid",
    131009: "A message variable is missing or not valid",
    132001: "The template no longer exists in WhatsApp",
    132005: "The message is too long after filling in the variables",
    132007: "The template breaks a WhatsApp policy",
    132015: "The template was paused by WhatsApp",
    132016: "The template was disabled by WhatsApp",
    100: "WhatsApp rejected the message details (check the header image)",
    0: "Couldn’t reach WhatsApp: retried later",
  };
  const n = Number(code);
  return Number.isFinite(n) && map[n] ? map[n] : code === "network" ? map[0] : "WhatsApp couldn’t deliver this message";
}

type Json = Record<string, unknown>;

async function call(method: "GET" | "POST", url: string, token: string, body?: unknown): Promise<Json> {
  if (token === DEMO_TOKEN) return demo(url, body);
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body !== undefined && { "Content-Type": "application/json" }) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    const timeout = (e as Error)?.name === "TimeoutError";
    // couldn't connect → nothing was sent (safe to retry); a timeout mid-request → it may have been sent
    throw new WhatsAppApiError(msg, 0, 0, timeout && method === "POST", !timeout || method !== "POST");
  }
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const err = (json.error ?? {}) as { message?: string; code?: number };
    throw new WhatsAppApiError(err.message || `WhatsApp API error ${res.status}`, Number(err.code ?? 0), res.status);
  }
  return json;
}

function demo(url: string, body: unknown): Json {
  if (url.includes("/messages")) return { messages: [{ id: `wamid.demo.${Date.now()}.${Math.random().toString(36).slice(2, 8)}` }] };
  if (url.includes("message_templates")) return { data: [] };
  if (url.includes("pricing_analytics")) return {};
  if (url.includes("subscribed_apps")) return { success: true };
  void body;
  return { display_phone_number: "+91 90000 00000", verified_name: "Demo Store", quality_rating: "GREEN", messaging_limit_tier: "TIER_1K", name_status: "APPROVED" };
}

const qs = (p: Record<string, string | number>) => new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString();

export const waApi = {
  /** display number, verified name, quality rating and messaging limit of the phone number */
  phoneNumber: (phoneNumberId: string, token: string) =>
    call("GET", `${graphUrl(phoneNumberId)}?${qs({ fields: "display_phone_number,verified_name,quality_rating,messaging_limit_tier,name_status,throughput" })}`, token),

  /** make sure the app receives this WhatsApp Business Account's webhooks */
  subscribeApp: (wabaId: string, token: string) => call("POST", graphUrl(`${wabaId}/subscribed_apps`), token),

  /** what Meta billed, per day and pricing category, between two Unix times */
  async pricingAnalytics(wabaId: string, token: string, start: number, end: number): Promise<Json[]> {
    const field = `pricing_analytics.start(${start}).end(${end}).granularity(DAILY).dimensions(["PRICING_CATEGORY"])`;
    const res = await call("GET", `${graphUrl(wabaId)}?${qs({ fields: field })}`, token);
    const data = ((res.pricing_analytics as Json)?.data as Json[]) ?? [];
    return data.flatMap((d) => (d.data_points as Json[]) ?? []);
  },

  /** every template on the account, following the paging cursor */
  async templates(wabaId: string, token: string): Promise<Json[]> {
    const all: Json[] = [];
    let url: string | null = `${graphUrl(`${wabaId}/message_templates`)}?${qs({ fields: "id,name,language,status,category,components,parameter_format,quality_score,rejected_reason", limit: 100 })}`;
    for (let page = 0; url && page < 50; page++) {
      const res: Json = await call("GET", url, token);
      all.push(...((res.data as Json[]) ?? []));
      url = ((res.paging as Json)?.next as string) ?? null;
    }
    return all;
  },

  /** one template message; the opaque data comes back on every status webhook */
  sendTemplate(phoneNumberId: string, token: string, to: string, name: string, language: string, components: Json[], opaque?: string) {
    return call("POST", graphUrl(`${phoneNumberId}/messages`), token, {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: to.replace(/^\+/, ""),
      type: "template",
      template: { name, language: { code: language }, ...(components.length && { components }) },
      ...(opaque && { biz_opaque_callback_data: opaque }),
    });
  },
};
