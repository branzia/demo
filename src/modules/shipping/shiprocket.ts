import "server-only";
import { timingSafeEqual } from "node:crypto";
import { ShippingError, type Booking, type CourierRate, type Parcel, type ShipOrder, type ShippingGateway, type TrackingUpdate } from "./gateway";

/**
 * Shiprocket external API (apiv2.shiprocket.in/v1/external), signed in with an API user
 * from .env (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD). The login token lasts 10 days;
 * it is kept for 9 and fetched again on a 401.
 */
const API = "https://apiv2.shiprocket.in/v1/external";

const g = globalThis as unknown as { shiprocketToken?: { value: string; expires: number } };

type Json = Record<string, unknown>;
type Res = { status: number; ok: boolean; json: Json; text: string };

const get = (obj: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const kg = (grams: number) => Math.max(0.05, Math.round(grams) / 1000);
const title = (s: string) => s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function logFailure(step: string, res: Res) {
  console.error(`[shiprocket] ${step} failed (${res.status}):`, res.text.slice(0, 500));
}

async function login(): Promise<string> {
  if (g.shiprocketToken && g.shiprocketToken.expires > Date.now()) return g.shiprocketToken.value;
  let res: Response;
  try {
    res = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email: process.env.SHIPROCKET_EMAIL, password: process.env.SHIPROCKET_PASSWORD }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ShippingError("The courier service is not reachable right now. Please try again in a few minutes.");
  }
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok || !json.token) {
    console.error("[shiprocket] login failed:", res.status, JSON.stringify(json).slice(0, 300));
    throw new ShippingError("Could not sign in to the courier service. Please try again later.");
  }
  g.shiprocketToken = { value: String(json.token), expires: Date.now() + 9 * 86_400_000 };
  return g.shiprocketToken.value;
}

async function send(method: "GET" | "POST", path: string, data: Json = {}, retry = true): Promise<Res> {
  const token = await login();
  const url = new URL(API + path);
  if (method === "GET") for (const [k, v] of Object.entries(data)) url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(method === "POST" && { "Content-Type": "application/json" }) },
      body: method === "POST" ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ShippingError("The courier service is not reachable right now. Please try again in a few minutes.");
  }
  if (res.status === 401 && retry) {
    g.shiprocketToken = undefined;
    return send(method, path, data, false);
  }
  const text = await res.text();
  let json: Json = {};
  try {
    json = JSON.parse(text) as Json;
  } catch {
    // not JSON
  }
  return { status: res.status, ok: res.ok, json, text };
}

function describe(status: string): TrackingUpdate {
  const upper = status.trim().toUpperCase();
  return { status: title(upper), delivered: upper === "DELIVERED", cancelled: upper.includes("CANCEL") };
}

/** City and state for a pincode (Shiprocket needs both). */
async function cityAndState(pincode: string, fallbackCity?: string | null): Promise<[string, string]> {
  const res = await send("GET", "/open/postcode/details", { postcode: pincode });
  const city = str(get(res.json, "postcode_details.city")) || fallbackCity || "";
  const state = str(get(res.json, "postcode_details.state"));
  if (!city || !state) {
    logFailure("postcode details", res);
    throw new ShippingError(`Couldn't find the city for pincode ${pincode}. Please check the delivery pincode.`);
  }
  return [city, state];
}

export const shiprocket: ShippingGateway = {
  name: "Shiprocket",
  description: "Book Delhivery, Blue Dart, DTDC and other couriers, print labels and track parcels across India.",

  isConfigured: () => Boolean(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD),

  async rates(from, to, weightGrams, cod): Promise<CourierRate[]> {
    const res = await send("GET", "/courier/serviceability/", { pickup_postcode: from, delivery_postcode: to, weight: kg(weightGrams), cod: cod ? 1 : 0 });
    if (res.status >= 500) {
      logFailure("serviceability", res);
      throw new ShippingError("Courier rates are not available right now.");
    }
    const recommended = str(get(res.json, "data.recommended_courier_company_id"));
    const list = res.ok ? ((get(res.json, "data.available_courier_companies") as Json[] | undefined) ?? []) : [];
    return list
      .map((c) => ({
        id: str(c.courier_company_id),
        name: str(c.courier_name) || "Courier",
        rate: Number(c.freight_charge ?? c.rate ?? 0),
        days: Number.isFinite(Number(c.estimated_delivery_days)) && c.estimated_delivery_days !== "" ? Number(c.estimated_delivery_days) : null,
        etd: c.etd ? str(c.etd) : null,
        cod: Boolean(Number(c.cod ?? 0)),
        recommended: str(c.courier_company_id) === recommended,
      }))
      .filter((c) => c.rate > 0 && (!cod || c.cod))
      .sort((a, b) => a.rate - b.rate);
  },

  async book(order: ShipOrder, parcel: Parcel, courierId): Promise<Booking> {
    const a = order.address ?? {};
    const pincode = str(a.pincode);
    const [city, state] = await cityAndState(pincode, a.city);
    const [firstName, ...rest] = order.customerName.trim().split(/\s+/);

    const payload: Json = {
      order_id: order.number + (order.attempts > 1 ? `-${order.attempts}` : ""),
      order_date: order.createdAt.toISOString().slice(0, 16).replace("T", " "),
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION || "Primary",
      billing_customer_name: firstName || "Customer",
      billing_last_name: rest.join(" "),
      billing_address: str(a.line).slice(0, 190),
      billing_city: city,
      billing_pincode: pincode,
      billing_state: state,
      billing_country: "India",
      billing_email: order.email || order.shopEmail,
      billing_phone: order.phone,
      shipping_is_billing: true,
      order_items: order.items.map((i) => ({
        name: i.name.slice(0, 190),
        sku: i.sku || `ITEM-${i.id}`,
        units: i.quantity,
        selling_price: Math.round((i.unitPrice ?? (i.price ?? 0) / Math.max(1, i.quantity)) * 100) / 100,
      })),
      payment_method: order.cod ? "COD" : "Prepaid",
      sub_total: order.subtotal,
      total_discount: order.discount,
      shipping_charges: order.deliveryFee,
      transaction_charges: order.codFee,
      length: parcel.lengthCm,
      breadth: parcel.breadthCm,
      height: parcel.heightCm,
      weight: kg(parcel.weightGrams),
    };
    if (process.env.SHIPROCKET_CHANNEL_ID) payload.channel_id = process.env.SHIPROCKET_CHANNEL_ID;

    const created = await send("POST", "/orders/create/adhoc", payload);
    const orderRef = str(created.json.order_id);
    const shipmentRef = str(created.json.shipment_id);
    if (!created.ok || !orderRef || !shipmentRef) {
      logFailure("create order", created);
      throw new ShippingError("The courier could not accept this order. Please check the address and pincode, then try again.");
    }

    const assigned = await send("POST", "/courier/assign/awb", { shipment_id: shipmentRef, ...(courierId && { courier_id: courierId }) });
    const awb = str(get(assigned.json, "response.data.awb_code"));
    if (!assigned.ok || Number(assigned.json.awb_assign_status) !== 1 || !awb) {
      logFailure("assign AWB", assigned);
      await send("POST", "/orders/cancel", { ids: [orderRef] }).catch(() => {});
      throw new ShippingError(
        /wallet|balance|recharge/i.test(assigned.text)
          ? "Your courier wallet balance is too low. Please recharge it and try again."
          : "No courier could take this parcel right now. Try another courier or try again later.",
      );
    }

    const pickup = await send("POST", "/courier/generate/pickup", { shipment_id: [shipmentRef] });
    if (!pickup.ok) logFailure("pickup request", pickup);
    const label = await send("POST", "/courier/generate/label", { shipment_id: [shipmentRef] });
    if (!label.ok) logFailure("label", label);
    const charge = Number(get(assigned.json, "response.data.freight_charges"));

    return {
      orderRef,
      shipmentRef,
      awb,
      courier: str(get(assigned.json, "response.data.courier_name")) || "Courier",
      charge: Number.isFinite(charge) && charge > 0 ? charge : null,
      labelUrl: str(label.json.label_url) || null,
      trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`,
    };
  },

  async cancel(order) {
    const res = await send("POST", "/orders/cancel", { ids: [order.courierOrderRef] });
    if (!res.ok) {
      logFailure("cancel", res);
      throw new ShippingError("The courier booking could not be cancelled. Please cancel it from your courier account.");
    }
  },

  async track(awb) {
    const res = await send("GET", `/courier/track/awb/${encodeURIComponent(awb)}`);
    if (!res.ok) {
      logFailure("track", res);
      throw new ShippingError("Tracking is not available right now.");
    }
    return { ...describe(str(get(res.json, "tracking_data.shipment_track.0.current_status"))), trackingUrl: str(get(res.json, "tracking_data.track_url")) || null };
  },

  parseWebhook(headers, body) {
    const token = process.env.SHIPROCKET_WEBHOOK_TOKEN || process.env.SHIPPING_WEBHOOK_TOKEN || "";
    const given = headers.get("x-api-key") ?? "";
    if (!token || given.length !== token.length || !timingSafeEqual(Buffer.from(given), Buffer.from(token))) return null;
    const b = (body ?? {}) as Json;
    const awb = str(b.awb);
    const status = str(b.current_status) || str(b.shipment_status);
    if (!awb || !status) return null;
    return { awb, ...describe(status) };
  },
};
