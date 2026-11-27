import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { Alert, ButtonLink, PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";
import { loadProductFormOptions } from "../form-data";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage({ searchParams }: PageProps<"/admin/catalog/products/new">) {
  const created = (await searchParams).created === "1";
  await requireAdmin("catalog.edit");
  const { categories, attributes, otherProducts, secondLanguage, designEnabled } = await loadProductFormOptions();
  const opts = { categories, attributes, otherProducts, secondLanguage, designEnabled };

  if (!opts.categories.length) {
    return (
      <>
        <PageHeader title="New product" />
        <Alert tone="amber">Create a category first.</Alert>
        <ButtonLink href="/admin/catalog/categories/new" className="mt-4">New category</ButtonLink>
      </>
    );
  }

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Products", href: "/admin/catalog/products" }, { label: "Create" }]} title="Create Product" />
      {created && <div className="mb-6"><Alert tone="green">Product created. Add the next one.</Alert></div>}
      <ProductForm {...opts} />
    </>
  );
}
