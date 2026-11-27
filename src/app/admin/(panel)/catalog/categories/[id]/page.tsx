import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { deleteCategory } from "@/modules/catalog/category-actions";
import { getSettings } from "@/modules/settings/service";
import { Card, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "Edit category" };

export default async function EditCategoryPage({ params }: PageProps<"/admin/catalog/categories/[id]">) {
  const admin = await requireAdmin("catalog.edit");
  const id = Number((await params).id);
  const [category, s] = await Promise.all([Number.isInteger(id) ? db.category.findUnique({ where: { id } }) : null, getSettings()]);
  if (!category) notFound();

  const alt = ((category.translations as Record<string, { name?: string; blurb?: string }> | null) ?? {})[s.second_language_code] ?? {};

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Categories", href: "/admin/catalog/categories" }, { label: category.name }, { label: "Edit" }]} title="Edit Category" />
      <CategoryForm
        category={{ ...category, nameAlt: alt.name, blurbAlt: alt.blurb }}
        secondLanguage={s.second_language_enabled ? s.second_language_label : null}
      />
      {can(admin, "catalog.delete") && (
        <Card title="Delete category" description="Only empty categories can be deleted." className="mt-8">
          <DeleteButton action={deleteCategory.bind(null, category.id)} confirmText={`Delete "${category.name}"?`} label="Delete category" />
        </Card>
      )}
    </>
  );
}
