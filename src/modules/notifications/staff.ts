import "server-only";
import { db } from "@/lib/db";
import type { Permission } from "@/modules/team/permissions";
import { pushToAdmins } from "./push";

/** Active admins whose role has the permission (Owners have all). */
export async function adminsAllowedTo(permission: Permission): Promise<number[]> {
  const admins = await db.admin.findMany({ where: { isActive: true }, select: { id: true, role: { select: { isOwner: true, permissions: true } } } });
  return admins
    .filter((a) => a.role.isOwner || (Array.isArray(a.role.permissions) && (a.role.permissions as string[]).includes(permission)))
    .map((a) => a.id);
}

export type StaffIcon = "order" | "quote" | "proof" | "warning" | "message";

export type StaffAlert = {
  permission: Permission;
  title: string;
  body: string;
  icon: StaffIcon;
  /** page in the admin panel */
  url: string;
  /** what the mobile app opens: {type, id, url} */
  data: Record<string, string>;
  /** false = only the bell in the admin panel, no phone push */
  push?: boolean;
};

/** Tell the staff who can see it: the bell in the admin panel, plus a push to their phones. */
export async function notifyStaff(a: StaffAlert): Promise<void> {
  const ids = await adminsAllowedTo(a.permission);
  if (!ids.length) return;
  await db.adminNotification.createMany({
    data: ids.map((adminId) => ({ adminId, title: a.title.slice(0, 191), body: a.body.slice(0, 500), icon: a.icon, url: a.url })),
  });
  if (a.push !== false) await pushToAdmins(ids, { title: a.title, body: a.body, data: a.data });
}
