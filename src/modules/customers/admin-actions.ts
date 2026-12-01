"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { destroyAllSessions } from "@/lib/auth/session";
import { DEMO_LOCKED, isDemoCustomer } from "@/lib/demo";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";

const CustomerSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(120),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").slice(-10))
    .pipe(z.union([z.literal(""), z.string().regex(/^\d{10}$/, "Enter a 10-digit phone number")]))
    .transform((v) => v || null),
  email: z.union([z.literal(""), z.email("Enter a valid email").max(191)]).transform((v) => v.toLowerCase() || null),
  company: z.string().trim().max(160).transform((v) => v || null),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.union([z.literal(""), z.string().regex(/^[0-9A-Z]{15}$/, "A GSTIN has 15 letters and numbers")]))
    .transform((v) => v || null),
  isActive: z.preprocess((v) => v === "on", z.boolean()),
});

/** Admin → Customers → Edit details. Blocking a customer also signs them out everywhere. */
export async function saveCustomer(id: number, _s: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("customers.edit");
  const parsed = CustomerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;
  if (!d.phone && !d.email) return { errors: { phone: ["Enter a phone number or an email"] } };

  const existing = await db.customer.findUnique({ where: { id } });
  if (!existing) return { error: "Customer not found." };
  if (isDemoCustomer(existing.email) && (d.email !== existing.email || !d.isActive)) return { error: DEMO_LOCKED };
  const clash = await db.customer.findFirst({
    where: { id: { not: id }, OR: [...(d.phone ? [{ phone: d.phone }] : []), ...(d.email ? [{ email: d.email }] : [])] },
    select: { phone: true, email: true },
  });
  if (clash) return clash.phone && clash.phone === d.phone ? { errors: { phone: ["Another customer has this phone number"] } } : { errors: { email: ["Another customer has this email"] } };

  await db.customer.update({ where: { id }, data: d });
  if (existing.isActive && !d.isActive) await destroyAllSessions("CUSTOMER", id);
  revalidatePath(`/admin/customers/${id}`);
  revalidatePath("/admin/customers");
  return { ok: "Saved" };
}
