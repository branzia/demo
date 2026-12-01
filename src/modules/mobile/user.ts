import "server-only";
import { getSettings } from "@/modules/settings/service";
import type { AdminWithRole } from "@/modules/team/access";
import { ALL_PERMISSIONS } from "@/modules/team/permissions";

/** The signed-in admin as the app sees it: what it may show (Owners get every permission) and the shop. */
export async function userPayload(admin: AdminWithRole, origin: string) {
  const settings = await getSettings();
  const permissions = admin.role.isOwner ? ALL_PERMISSIONS : Array.isArray(admin.role.permissions) ? (admin.role.permissions as string[]) : [];
  return {
    id: admin.id,
    name: admin.name,
    phone: admin.phone,
    email: admin.email,
    role: admin.role.name,
    permissions,
    shop: { name: settings.store_name, logo: settings.logo ? (/^https?:\/\//.test(settings.logo) ? settings.logo : origin + settings.logo) : null, website: origin },
  };
}

/** "+91 98765-43210" → "9876543210"; blank → null. */
export function normalisePhone(phone: unknown): string | null {
  let digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits || null;
}
