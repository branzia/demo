import "server-only";
import { forbidden, redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth/session";
import type { Permission } from "./permissions";

export type AdminWithRole = NonNullable<Awaited<ReturnType<typeof currentAdmin>>>;

/** Does this admin have the permission? Owner roles have every permission. */
export function can(admin: Pick<AdminWithRole, "role"> | null | undefined, permission: Permission): boolean {
  if (!admin) return false;
  if (admin.role.isOwner) return true;
  const list = Array.isArray(admin.role.permissions) ? (admin.role.permissions as string[]) : [];
  return list.includes(permission);
}

/**
 * Use at the top of every admin page and Server Action.
 * Redirects to the login page when signed out, and shows 403 when the permission is missing.
 */
export async function requireAdmin(permission?: Permission): Promise<AdminWithRole> {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  if (permission && !can(admin, permission)) forbidden();
  return admin;
}
