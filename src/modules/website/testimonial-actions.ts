"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { deleteUpload, isFile, saveUpload, UploadError } from "@/lib/storage";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";

const TestimonialSchema = z.object({
  name: z.string().trim().min(2, "Enter the customer's name").max(120),
  location: z.string().trim().max(120).transform((v) => v || null),
  message: z.string().trim().min(5, "Enter what they said").max(1000),
  rating: z.coerce.number().int().min(1).max(5),
  givenOn: z.union([z.literal(""), z.iso.date()]).transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null)),
  isActive: z.preprocess((v) => v === "on", z.boolean()),
});

function refresh() {
  revalidatePath("/admin/testimonials");
  revalidatePath("/", "layout");
}

export async function saveTestimonial(id: number | null, _s: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("website.edit");
  const parsed = TestimonialSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  const existing = id ? await db.testimonial.findUnique({ where: { id } }) : null;
  if (id && !existing) return { error: "Testimonial not found." };

  let photo = existing?.photo ?? null;
  const upload = form.get("photo");
  try {
    if (isFile(upload)) photo = await saveUpload(upload, "testimonials", { maxMb: 2 });
  } catch (e) {
    if (e instanceof UploadError) return { errors: { photo: [e.message] } };
    throw e;
  }
  if (form.get("removePhoto") === "on" && !isFile(upload)) photo = null;

  if (existing) {
    await db.testimonial.update({ where: { id: existing.id }, data: { ...parsed.data, photo } });
    if (existing.photo !== photo) await deleteUpload(existing.photo);
  } else {
    const last = await db.testimonial.aggregate({ _max: { sortOrder: true } });
    await db.testimonial.create({ data: { ...parsed.data, photo, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
  }
  refresh();
  redirect("/admin/testimonials");
}

export async function deleteTestimonial(id: number): Promise<FormState> {
  await requireAdmin("website.delete");
  const t = await db.testimonial.findUnique({ where: { id } });
  if (!t) return { error: "Testimonial not found." };
  await db.testimonial.delete({ where: { id } });
  await deleteUpload(t.photo);
  refresh();
  return { ok: "Deleted" };
}

/** Delete from the list page (row action in a modal). */
export async function deleteTestimonialRow(id: number): Promise<FormState> {
  return deleteTestimonial(id);
}

/** Swap with the neighbour above / below in the home page order. */
export async function moveTestimonial(id: number, direction: "up" | "down"): Promise<void> {
  await requireAdmin("website.edit");
  const all = await db.testimonial.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "desc" }], select: { id: true } });
  const i = all.findIndex((t) => t.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return;
  [all[i], all[j]] = [all[j], all[i]];
  await db.$transaction(all.map((t, n) => db.testimonial.update({ where: { id: t.id }, data: { sortOrder: n + 1 } })));
  refresh();
}
