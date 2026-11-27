import "server-only";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import type { CustomOptionType } from "@/modules/catalog/types";

/** Everything the product form needs besides the product itself. */
export async function loadProductFormOptions(exceptProductId?: number) {
  const [categories, attributes, otherProducts, s] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.attribute.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.product.findMany({ where: exceptProductId ? { id: { not: exceptProductId } } : {}, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    getSettings(),
  ]);

  return {
    categories,
    attributes: attributes.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type as CustomOptionType,
      multiple: a.multiple,
      values: Array.isArray(a.values) ? (a.values as string[]) : [],
    })),
    otherProducts,
    secondLanguage: s.second_language_enabled ? s.second_language_label : null,
    secondLanguageCode: s.second_language_code,
    designEnabled: s.feature_design_upload,
  };
}
