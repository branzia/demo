"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { saveSettings } from "@/modules/settings/service";
import { publicOrigin } from "@/modules/ai/oauth";
import { createPairingCode, qrPayload } from "./pairing";

const PAGE = "/admin/settings/mobile-app";

/** A fresh one-time sign-in QR for the signed-in admin's phone (2 minutes). */
export async function newPairingCode(): Promise<{ svg: string; expiresAt: string }> {
  const admin = await requireAdmin();
  const code = await createPairingCode(admin.id);
  const payload = qrPayload(code.code, publicOrigin(await headers()));
  const svg = await QRCode.toString(payload, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#111827", light: "#ffffff" } });
  return { svg, expiresAt: code.expiresAt.toISOString() };
}

export async function signOutPhone(tokenId: number): Promise<FormState> {
  const admin = await requireAdmin();
  const { count } = await db.apiToken.deleteMany({ where: { id: tokenId, adminId: admin.id } });
  revalidatePath(PAGE);
  return count ? { ok: "Phone signed out" } : { error: "That phone was already signed out." };
}

export async function signOutAllPhones(): Promise<FormState> {
  const admin = await requireAdmin();
  await db.$transaction([db.apiToken.deleteMany({ where: { adminId: admin.id } }), db.deviceToken.deleteMany({ where: { adminId: admin.id } })]);
  revalidatePath(PAGE);
  return { ok: "Signed out of the app on every phone" };
}

export async function savePhoneAlerts(_s: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("settings.edit");
  await saveSettings({
    notify_new_order: form.get("notify_new_order") === "on",
    notify_new_quote: form.get("notify_new_quote") === "on",
    notify_new_message: form.get("notify_new_message") === "on",
  });
  revalidatePath(PAGE);
  return { ok: "Phone alerts saved" };
}
