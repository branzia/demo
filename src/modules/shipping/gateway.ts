/**
 * A courier aggregator (Shiprocket, NimbusPost, …). Each driver turns the provider's API
 * into these plain shapes, so checkout, the admin order page and the webhook never depend
 * on one provider. Add a driver by implementing this and listing it in ./service.ts.
 */

/** A message that is safe to show to staff or customers. */
export class ShippingError extends Error {}

export type CourierRate = { id: string; name: string; rate: number; days: number | null; etd: string | null; cod: boolean; recommended: boolean };

export type Parcel = { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number };

export type Booking = { orderRef: string; shipmentRef: string; awb: string; courier: string; charge: number | null; labelUrl: string | null; trackingUrl: string | null };

export type TrackingUpdate = { status: string; delivered: boolean; cancelled: boolean };

/** What a driver needs to know about the order it books. */
export type ShipOrder = {
  number: string;
  createdAt: Date;
  customerName: string;
  phone: string;
  email: string | null;
  address: { line?: string; city?: string | null; state?: string | null; pincode?: string } | null;
  items: { id: number; name: string; sku: string | null; quantity: number; unitPrice: number | null; price: number | null }[];
  cod: boolean;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  codFee: number;
  attempts: number;
  courierOrderRef: string | null;
  shopEmail: string;
};

export interface ShippingGateway {
  /** Shown to staff, e.g. "Shiprocket". */
  name: string;
  description: string;
  /** Are the sign-in details for this provider in .env? */
  isConfigured(): boolean;
  /** Couriers that deliver to the pincode, cheapest first. Empty = not serviceable. */
  rates(fromPincode: string, toPincode: string, weightGrams: number, cod: boolean): Promise<CourierRate[]>;
  /** Create the shipment, assign a tracking number with the chosen courier (or the provider's pick) and request a pickup. */
  book(order: ShipOrder, parcel: Parcel, courierId: string | null): Promise<Booking>;
  cancel(order: ShipOrder): Promise<void>;
  track(awb: string): Promise<TrackingUpdate & { trackingUrl: string | null }>;
  /** Read a status push from the provider, or null when it isn't one we trust. */
  parseWebhook(headers: Headers, body: unknown): (TrackingUpdate & { awb: string }) | null;
}
