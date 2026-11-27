import "server-only";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import { setOrderStatus } from "@/modules/orders/service";
import { isOpen } from "@/modules/customers/orders";
import type { ResolvedLine } from "@/modules/cart/service";
import { ShippingError, type CourierRate, type Parcel, type ShipOrder, type ShippingGateway } from "./gateway";
import { shiprocket } from "./shiprocket";

/**
 * Courier booking, tracking and live courier rates through the gateway chosen by
 * SHIPPING_DRIVER in .env. Without a driver all of this is off and the shop keeps
 * using the flat fees from Admin → Shipping.
 */

const DRIVERS: Record<string, ShippingGateway> = { shiprocket };

const envInt = (key: string, fallback: number) => Math.max(1, Number(process.env[key]) || fallback);
const DEFAULT_WEIGHT = () => envInt("SHIPPING_DEFAULT_WEIGHT_GRAMS", 500);
const RATE_CACHE_MS = 60 * 60_000;

export function gateway(): ShippingGateway | null {
  return DRIVERS[(process.env.SHIPPING_DRIVER ?? "").trim().toLowerCase()] ?? null;
}

export const shippingEnabled = () => Boolean(gateway()?.isConfigured());

function requireGateway(): ShippingGateway {
  const gw = gateway();
  if (!gw?.isConfigured()) throw new ShippingError("Courier booking is not set up yet.");
  return gw;
}

/** Every gateway the shop could use, and whether it is connected. */
export function gateways() {
  const selected = (process.env.SHIPPING_DRIVER ?? "").trim().toLowerCase();
  return Object.entries(DRIVERS).map(([key, gw]) => ({
    key,
    name: gw.name,
    description: gw.description,
    status: key !== selected ? ("available" as const) : gw.isConfigured() ? ("connected" as const) : ("not_connected" as const),
  }));
}

async function pickupPincode(): Promise<string> {
  const pin = String((await getSettings()).pickup_pincode || process.env.SHIPPING_PICKUP_PINCODE || "").trim();
  if (!/^\d{6}$/.test(pin)) throw new ShippingError("Set the pickup pincode in Admin → Shipping first.");
  return pin;
}

const g = globalThis as unknown as { courierRates?: Map<string, { at: number; rates: CourierRate[] }> };

/** Couriers for a pincode and weight, cheapest first (kept for an hour). */
export async function courierRates(pincode: string, weightGrams: number, cod: boolean): Promise<CourierRate[]> {
  const from = await pickupPincode();
  const key = [from, pincode, weightGrams, cod ? 1 : 0].join(":");
  g.courierRates ??= new Map();
  const hit = g.courierRates.get(key);
  if (hit && hit.at > Date.now() - RATE_CACHE_MS) return hit.rates;
  const rates = await requireGateway().rates(from, pincode, weightGrams, cod);
  g.courierRates.set(key, { at: Date.now(), rates });
  if (g.courierRates.size > 2000) g.courierRates.clear();
  return rates;
}

/** Cheapest courier rate in whole rupees, or null when no courier delivers there. */
export async function checkoutCourierRate(pincode: string, weightGrams: number, cod: boolean): Promise<number | null> {
  const rates = await courierRates(pincode, weightGrams, cod);
  return rates.length ? Math.ceil(rates[0].rate) : null;
}

/** Live rates at checkout: the gateway is connected and the shop switched them on. */
export async function liveRatesEnabled(): Promise<boolean> {
  return shippingEnabled() && Boolean((await getSettings()).delivery_courier_live);
}

/** Packed weight of the lines that ship. Variants without a weight count as the default (500 g). */
export function cartWeight(lines: Pick<ResolvedLine, "requiresShipping" | "weightGrams" | "qty">[]): number {
  const shipping = lines.filter((l) => l.requiresShipping);
  if (!shipping.length) return DEFAULT_WEIGHT();
  return Math.max(1, shipping.reduce((sum, l) => sum + (l.weightGrams > 0 ? l.weightGrams : DEFAULT_WEIGHT() * Math.max(1, l.qty)), 0));
}

const orderInclude = { items: { orderBy: { id: "asc" as const }, include: { product: { select: { requiresShipping: true } } } } };
type CourierOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

function loadOrder(orderId: number) {
  return db.order.findUnique({ where: { id: orderId }, include: orderInclude });
}

/** Does the courier collect cash for this order? */
export const collectsCod = (o: Pick<CourierOrder, "paymentMethod" | "paymentStatus" | "status">) => o.paymentMethod === "cod" && o.paymentStatus === "pending" && isOpen(o.status);

/** Parcel to pre-fill the booking form: packed weight of the items plus the default box size. */
export async function parcelFor(o: CourierOrder): Promise<Parcel> {
  const variants = await db.productVariant.findMany({ where: { id: { in: o.items.map((i) => i.variantId ?? 0) } }, select: { id: true, weightGrams: true } });
  const weight = new Map(variants.map((v) => [v.id, v.weightGrams ?? 0]));
  return {
    weightGrams: cartWeight(
      o.items.map((i) => ({ requiresShipping: i.product?.requiresShipping ?? true, qty: i.quantity, weightGrams: (weight.get(i.variantId ?? 0) ?? 0) * i.quantity })),
    ),
    lengthCm: envInt("SHIPPING_DEFAULT_LENGTH_CM", 25),
    breadthCm: envInt("SHIPPING_DEFAULT_BREADTH_CM", 20),
    heightCm: envInt("SHIPPING_DEFAULT_HEIGHT_CM", 5),
  };
}

export const pincodeOf = (o: { address: unknown }) => String((o.address as { pincode?: string } | null)?.pincode ?? "");

/** Can staff book a courier for this order right now? */
export function canBook(o: Pick<CourierOrder, "deliveryMethod" | "address" | "courierAwb" | "status">): boolean {
  return shippingEnabled() && o.deliveryMethod === "courier" && /^\d{6}$/.test(pincodeOf(o)) && !o.courierAwb && isOpen(o.status);
}

async function shipOrder(o: CourierOrder): Promise<ShipOrder> {
  const s = await getSettings();
  return {
    number: o.number,
    createdAt: o.createdAt,
    customerName: o.customerName,
    phone: o.phone,
    email: o.email,
    address: o.address as ShipOrder["address"],
    items: o.items
      .filter((i) => i.product?.requiresShipping ?? true)
      .map((i) => ({ id: i.id, name: i.name, sku: i.sku, quantity: i.quantity, unitPrice: i.unitPrice === null ? null : Number(i.unitPrice), price: i.price === null ? null : Number(i.price) })),
    cod: collectsCod(o),
    subtotal: Number(o.subtotal),
    discount: Number(o.discount),
    deliveryFee: Number(o.deliveryFee),
    codFee: Number(o.codFee),
    attempts: o.courierAttempts,
    courierOrderRef: o.courierOrderRef,
    shopEmail: s.email,
  };
}

/** Book the parcel and move the order to "Out for delivery". */
export async function bookCourier(orderId: number, parcel: Parcel, courierId: string | null, by: string) {
  const o = await loadOrder(orderId);
  if (!o || !canBook(o)) throw new ShippingError("This order can’t be booked with a courier.");
  const gw = requireGateway();
  const attempts = o.courierAttempts + 1;
  await db.order.update({ where: { id: o.id }, data: { courierAttempts: attempts } });

  let quoted: number | null = null;
  if (courierId) {
    try {
      quoted = (await courierRates(pincodeOf(o), parcel.weightGrams, collectsCod(o))).find((r) => r.id === courierId)?.rate ?? null;
    } catch {
      // the rate is only kept for the shop's records
    }
  }

  const booking = await gw.book({ ...(await shipOrder(o)), attempts }, parcel, courierId);
  await db.order.update({
    where: { id: o.id },
    data: {
      courierProvider: gw.name,
      courierOrderRef: booking.orderRef,
      courierShipmentRef: booking.shipmentRef,
      courierAwb: booking.awb,
      courierName: booking.courier.slice(0, 120),
      courierStatus: "Pickup scheduled",
      courierCharge: booking.charge ?? quoted,
      courierLabelUrl: booking.labelUrl,
      courierTrackingUrl: booking.trackingUrl,
    },
  });

  const note = `Booked with ${booking.courier} · AWB ${booking.awb}`;
  if (o.status === "shipped" || o.status === "delivered") await db.orderStatusHistory.create({ data: { orderId: o.id, status: o.status, note, by } });
  else await setOrderStatus(o.id, "shipped", note, by);
  return booking;
}

const CLEARED = {
  courierOrderRef: null,
  courierShipmentRef: null,
  courierAwb: null,
  courierName: null,
  courierStatus: null,
  courierCharge: null,
  courierLabelUrl: null,
  courierTrackingUrl: null,
};

/** Cancel the courier booking; the order can then be booked again. */
export async function cancelCourier(orderId: number, by: string): Promise<void> {
  const o = await loadOrder(orderId);
  if (!o?.courierAwb) return;
  await requireGateway().cancel(await shipOrder(o));
  await db.order.update({ where: { id: o.id }, data: CLEARED });
  await db.orderStatusHistory.create({ data: { orderId: o.id, status: o.status, note: `Courier booking cancelled (AWB ${o.courierAwb})`, by } });
}

/**
 * A cancelled order must not leave a courier pickup booked. Called when an order is cancelled;
 * a failure is noted on the order for staff instead of stopping the cancellation.
 */
export async function cancelCourierForCancelledOrder(orderId: number, by: string): Promise<void> {
  try {
    await cancelCourier(orderId, by);
  } catch (e) {
    const msg = e instanceof ShippingError ? e.message : "The courier booking could not be cancelled. Please cancel it from your courier account.";
    if (!(e instanceof ShippingError)) console.error("[shipping] cancel failed:", e);
    const o = await db.order.findUnique({ where: { id: orderId }, select: { status: true } });
    if (o) await db.orderStatusHistory.create({ data: { orderId, status: o.status, note: msg.slice(0, 500), by: "System" } });
  }
}

async function applyUpdate(orderId: number, update: { status: string; delivered: boolean }) {
  const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, status: true, courierName: true } });
  if (!o) return null;
  if (update.status) await db.order.update({ where: { id: o.id }, data: { courierStatus: update.status.slice(0, 120) } });
  if (update.delivered && o.status !== "delivered" && o.status !== "cancelled") {
    await setOrderStatus(o.id, "delivered", `Delivered by ${o.courierName || "courier"}`, o.courierName || "Courier");
  }
  return update.status;
}

/** Fetch the latest tracking status from the courier. */
export async function refreshTracking(orderId: number): Promise<string | null> {
  const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, courierAwb: true } });
  if (!o?.courierAwb) return null;
  const update = await requireGateway().track(o.courierAwb);
  if (update.trackingUrl) await db.order.update({ where: { id: o.id }, data: { courierTrackingUrl: update.trackingUrl } });
  return applyUpdate(o.id, update);
}

/** A status push from the courier. False = not a request we trust. */
export async function handleCourierWebhook(headers: Headers, body: unknown): Promise<boolean> {
  const update = gateway()?.parseWebhook(headers, body);
  if (!update) return false;
  const o = await db.order.findFirst({ where: { courierAwb: update.awb }, select: { id: true } });
  if (o) await applyUpdate(o.id, update);
  else console.info(`[shipping] update for an unknown AWB ${update.awb}`);
  return true;
}

/** Worker job: refresh tracking of parcels still on their way (in case a webhook was missed). */
export async function refreshOpenShipments(): Promise<string> {
  if (!shippingEnabled()) return "courier not connected";
  const open = await db.order.findMany({ where: { status: "shipped", courierAwb: { not: null } }, select: { id: true }, take: 100 });
  let ok = 0;
  for (const o of open) {
    try {
      await refreshTracking(o.id);
      ok++;
    } catch {
      // try again next time
    }
  }
  return `checked ${ok} of ${open.length}`;
}

export { ShippingError };
export { loadOrder as loadCourierOrder };
