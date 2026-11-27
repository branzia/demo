import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { PageHeader } from "@/components/ui";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "New category" };

export default async function NewCategoryPage() {
  await requireAdmin("catalog.edit");
  const s = await getSettings();
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Categories", href: "/admin/catalog/categories" }, { label: "Create" }]} title="Create Category" />
      <CategoryForm secondLanguage={s.second_language_enabled ? s.second_language_label : null} />
    </>
  );
}
