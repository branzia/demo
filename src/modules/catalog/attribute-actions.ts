"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { CUSTOM_OPTION_TYPES } from "./types";

const AttributeSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(100),
  type: z.enum(CUSTOM_OPTION_TYPES),
  multiple: z.preprocess((v) => v === "on", z.boolean()),
  values: z.string().max(5000).optional(),
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
  isActive: z.preprocess((v) => v === "on", z.boolean()),
});

export async function saveAttribute(id: number | null, _s: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("catalog.edit");
  const parsed = AttributeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const d = parsed.data;

  const values =
    d.type === "select"
      ? [...new Set((d.values ?? "").split("\n").map((v) => v.trim()).filter(Boolean))].slice(0, 50)
      : [];
  if (d.type === "select" && values.length < 2) return { errors: { values: ["Add at least two choices, one per line"] } };

  const data = { name: d.name, type: d.type, multiple: d.type === "file" && d.multiple, values, sortOrder: d.sortOrder, isActive: d.isActive };

  if (id) {
    if (!(await db.attribute.findUnique({ where: { id } }))) return { error: "Attribute not found." };
    await db.attribute.update({ where: { id }, data });
  } else {
    await db.attribute.create({ data });
  }
  revalidatePath("/admin/catalog/attributes");
  redirect("/admin/catalog/attributes");
}

export async function deleteAttribute(id: number): Promise<FormState> {
  await requireAdmin("catalog.delete");
  // Products keep a copy of the question, so deleting the attribute never breaks them.
  await db.attribute.delete({ where: { id } }).catch(() => null);
  revalidatePath("/admin/catalog/attributes");
  redirect("/admin/catalog/attributes");
}
