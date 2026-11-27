"use server";

import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { sendTestEmail } from "./emails";
import type { FormState } from "@/modules/team/schemas";

/** The bell in the admin top bar: the signed-in admin's own notifications. */

export type BellItem = { id: number; title: string; body: string | null; icon: string; url: string | null; read: boolean; at: string };

export async function bellUnread(): Promise<number> {
  const admin = await requireAdmin();
  return db.adminNotification.count({ where: { adminId: admin.id, readAt: null } });
}

export async function bellList(): Promise<{ items: BellItem[]; unread: number }> {
  const admin = await requireAdmin();
  const [rows, unread] = await Promise.all([
    db.adminNotification.findMany({ where: { adminId: admin.id }, orderBy: { id: "desc" }, take: 50 }),
    db.adminNotification.count({ where: { adminId: admin.id, readAt: null } }),
  ]);
  return {
    unread,
    items: rows.map((r) => ({ id: r.id, title: r.title, body: r.body, icon: r.icon, url: r.url, read: r.readAt !== null, at: r.createdAt.toISOString() })),
  };
}

export async function bellMarkRead(id: number): Promise<void> {
  const admin = await requireAdmin();
  await db.adminNotification.updateMany({ where: { id, adminId: admin.id, readAt: null }, data: { readAt: new Date() } });
}

export async function bellMarkAllRead(): Promise<void> {
  const admin = await requireAdmin();
  await db.adminNotification.updateMany({ where: { adminId: admin.id, readAt: null }, data: { readAt: new Date() } });
}

export async function bellDelete(id: number): Promise<void> {
  const admin = await requireAdmin();
  await db.adminNotification.deleteMany({ where: { id, adminId: admin.id } });
}

export async function bellClear(): Promise<void> {
  const admin = await requireAdmin();
  await db.adminNotification.deleteMany({ where: { adminId: admin.id } });
}

/** Settings → Emails → "Send test email". */
export async function sendTestEmailAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("settings.edit");
  const to = String(form.get("address") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { errors: { address: ["Enter a valid email address."] } };
  if (await sendTestEmail(to)) return { ok: `Test email sent. Check the inbox (and spam folder) of ${to}.` };
  return { error: "The email could not be sent. The mail server for the website (MAIL_HOST in the .env file) isn’t set up correctly yet." };
}
