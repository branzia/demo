"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/tokens";
import { rateLimit } from "@/lib/rate-limit";

export type LoginState = { error?: string; email?: string } | undefined;

const LoginSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1),
  next: z.string().optional(),
});

/** Only allow redirects back into the admin panel. */
function safeNext(next?: string) {
  return next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
}

export async function adminLogin(_state: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse(Object.fromEntries(formData));
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: "Enter your email and password.", email };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const limit = rateLimit(`admin-login:${ip}:${parsed.data.email}`, 10, 10 * 60);
  if (!limit.ok) return { error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfter / 60)} min.`, email };

  const admin = await db.admin.findUnique({ where: { email: parsed.data.email } });
  const valid = await verifyPassword(parsed.data.password, admin?.passwordHash);
  if (!admin || !valid) return { error: "Wrong email or password.", email };
  if (!admin.isActive) return { error: "This account is switched off. Ask the shop owner.", email };

  await createSession("ADMIN", admin.id, formData.get("remember") === "on");
  await db.admin.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });
  redirect(safeNext(parsed.data.next));
}

export async function adminLogout(): Promise<void> {
  await destroySession("ADMIN");
  redirect("/admin/login");
}
