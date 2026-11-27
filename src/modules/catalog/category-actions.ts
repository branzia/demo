"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { deleteUpload, isFile, saveUpload, UploadError } from "@/lib/storage";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { getSettings } from "@/modules/settings/service";
import { uniqueSlug } from "./slug";

const CategorySchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(191),
  slug: z.string().trim().max(180).optional(),
  blurb: z.string().trim().max(500).optional(),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
  isActive: z.preprocess((v) => v === "on", z.boolean()),
  nameAlt: z.string().trim().max(191).optional(),
  blurbAlt: z.string().trim().max(500).optional(),
});

export async function saveCategory(id: number | null, _s: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("catalog.edit");
  const parsed = CategorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;

  const existing = id ? await db.category.findUnique({ where: { id } }) : null;
  if (id && !existing) return { error: "Category not found." };

  let image = existing?.image ?? null;
  const upload = formData.get("image");
  try {
    if (isFile(upload)) image = await saveUpload(upload, "categories");
  } catch (e) {
    if (e instanceof UploadError) return { errors: { image: [e.message] } };
    throw e;
  }
  if (formData.get("removeImage") === "on" && !isFile(upload)) image = null;

  const { second_language_code: lang } = await getSettings();
  const translations = { ...((existing?.translations as object) ?? {}), [lang]: { name: d.nameAlt || undefined, blurb: d.blurbAlt || undefined } };

  const data = {
    name: d.name,
    slug: await uniqueSlug("category", d.slug || d.name, existing?.id),
    blurb: d.blurb || null,
    sortOrder: d.sortOrder,
    isActive: d.isActive,
    image,
    translations,
  };

  if (existing) {
    await db.category.update({ where: { id: existing.id }, data });
    if (existing.image !== image) await deleteUpload(existing.image);
  } else {
    await db.category.create({ data });
  }

  revalidatePath("/", "layout");
  redirect("/admin/catalog/categories");
}

export async function deleteCategory(id: number): Promise<FormState> {
  await requireAdmin("catalog.delete");
  const category = await db.category.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!category) return { error: "Category not found." };
  if (category._count.products > 0) {
    return { error: `This category has ${category._count.products} product(s). Move or delete them first.` };
  }
  await db.category.delete({ where: { id } });
  await deleteUpload(category.image);
  revalidatePath("/", "layout");
  redirect("/admin/catalog/categories");
}
