"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { createSession, destroyAllSessions } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/tokens";
import { DEMO_LOCKED, isDemoAdmin } from "@/lib/demo";
import { requireAdmin } from "./access";
import { passwordRule, type FormState } from "./schemas";

const ProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(120),
  phone: z.string().trim().max(15).optional().transform((v) => v || null),
});

export async function updateProfile(_s: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = ProfileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  await db.admin.update({ where: { id: admin.id }, data: parsed.data });
  revalidatePath("/admin", "layout");
  return { ok: "Profile saved." };
}

const PasswordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password"),
    password: passwordRule,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords don't match" });

export async function changePassword(_s: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (isDemoAdmin(admin.email)) return { errors: { current: [DEMO_LOCKED] } };
  const parsed = PasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  if (!(await verifyPassword(parsed.data.current, admin.passwordHash))) {
    return { errors: { current: ["Current password is wrong"] } };
  }

  await db.admin.update({ where: { id: admin.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
  // Sign out every other device, then start a fresh session here.
  await destroyAllSessions("ADMIN", admin.id);
  await createSession("ADMIN", admin.id);
  return { ok: "Password changed. Other devices have been signed out." };
}
