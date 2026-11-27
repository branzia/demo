"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";

/** Admin → Quote Requests: add a phone / walk-in enquiry, edit any enquiry, delete. */

const optional = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().positive().nullable());

const QuoteSchema = z.object({
  name: z.string().trim().min(2, "Enter the customer's name").max(120),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[^\d+]/g, ""))
    .pipe(z.union([z.literal(""), z.string().regex(/^\+?\d{10,14}$/, "Enter a valid phone number")]))
    .transform((v) => v || null),
  email: z.union([z.literal(""), z.email("Enter a valid email").max(191)]).transform((v) => v || null),
  source: z.enum(["web", "instagram", "facebook", "whatsapp", "phone"]),
  categoryId: optionalId,
  productId: optionalId,
  subject: optional(191),
  quantity: optional(60),
  neededBy: z.union([z.literal(""), z.iso.date()]).transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  details: optional(5000),
  status: z.enum(["new", "contacted", "quoted", "won", "lost"]),
  quotedAmount: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0, "Amount can't be negative").max(99_999_999).nullable()),
  adminNotes: optional(5000),
});

export async function saveQuote(id: number | null, _s: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("quotes.edit");
  const parsed = QuoteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const data = parsed.data;

  if (id) {
    const updated = await db.quoteRequest.updateMany({ where: { id }, data });
    if (!updated.count) return { error: "Enquiry not found." };
  } else {
    await db.quoteRequest.create({ data });
  }
  revalidatePath("/admin", "layout");
  return { ok: id ? "Saved" : "Enquiry added" };
}

export async function deleteQuote(id: number): Promise<FormState> {
  await requireAdmin("quotes.delete");
  await db.quoteRequest.deleteMany({ where: { id } });
  revalidatePath("/admin", "layout");
  return { ok: "Deleted" };
}
