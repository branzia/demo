"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { formatInr } from "@/modules/catalog/pricing";
import { bookCourier, cancelCourier, collectsCod, courierRates, loadCourierOrder, pincodeOf, refreshTracking, ShippingError } from "./service";

/** Courier buttons on the admin order page. */

function refresh(id: number) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/account", "layout");
}

const failure = (e: unknown, fallback: string): FormState => {
  if (!(e instanceof ShippingError)) console.error("[shipping]", e);
  return { error: e instanceof ShippingError ? e.message : fallback };
};

/** Couriers for the order's pincode at this weight, e.g. "Delhivery Surface · ₹62 · 4 days". */
export async function courierOptions(orderId: number, weightGrams: number): Promise<{ options: { id: string; label: string }[]; error?: string }> {
  await requireAdmin("orders.edit");
  const o = await loadCourierOrder(orderId);
  if (!o) return { options: [], error: "Order not found." };
  try {
    const rates = await courierRates(pincodeOf(o), Math.max(10, Math.round(weightGrams) || 0), collectsCod(o));
    return {
      options: rates.map((r) => ({
        id: r.id,
        label: [r.name, formatInr(r.rate), r.days ? `${r.days} day${r.days === 1 ? "" : "s"}` : r.etd, r.recommended ? "recommended" : null].filter(Boolean).join(" · "),
      })),
    };
  } catch (e) {
    return { options: [], error: e instanceof ShippingError ? e.message : "Courier list isn’t available right now." };
  }
}

const int = (form: FormData, key: string, min: number, max: number) => {
  const n = Math.round(Number(form.get(key)));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

export async function bookCourierAction(orderId: number, _s: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin("orders.edit");
  const parcel = {
    weightGrams: int(form, "weight_grams", 10, 100_000),
    lengthCm: int(form, "length_cm", 1, 300),
    breadthCm: int(form, "breadth_cm", 1, 300),
    heightCm: int(form, "height_cm", 1, 300),
  };
  const errors: Record<string, string[]> = {};
  if (!parcel.weightGrams) errors.weight_grams = ["Weight must be between 10 g and 100 kg."];
  if (!parcel.lengthCm || !parcel.breadthCm || !parcel.heightCm) errors.length_cm = ["Box sides must be between 1 and 300 cm."];
  if (Object.keys(errors).length) return { errors };
  try {
    const booking = await bookCourier(orderId, parcel as { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number }, String(form.get("courier") ?? "") || null, admin.name);
    refresh(orderId);
    return { ok: `Courier booked: ${booking.courier} · tracking no. ${booking.awb}. Print the label and keep the parcel ready for pickup.` };
  } catch (e) {
    return failure(e, "The courier could not be booked. Please try again.");
  }
}

export async function cancelCourierAction(orderId: number): Promise<FormState> {
  const admin = await requireAdmin("orders.edit");
  try {
    await cancelCourier(orderId, admin.name);
    refresh(orderId);
    return { ok: "Courier booking cancelled" };
  } catch (e) {
    return failure(e, "The booking could not be cancelled.");
  }
}

export async function refreshTrackingAction(orderId: number): Promise<FormState> {
  await requireAdmin("orders.view");
  try {
    const status = await refreshTracking(orderId);
    refresh(orderId);
    return { ok: status ? `Tracking updated: ${status}` : "Tracking updated" };
  } catch (e) {
    return failure(e, "Tracking is not available right now.");
  }
}
