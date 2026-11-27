import type { Metadata } from "next";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/20/solid";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { deleteProduct } from "@/modules/catalog/product-actions";
import { CustomOptionSchema, ProductOptionSchema, QuantityDiscountSchema, jsonArray } from "@/modules/catalog/types";
import { Alert, ButtonLink, Card, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { ProductForm } from "../product-form";
import { loadProductFormOptions } from "../form-data";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params, searchParams }: PageProps<"/admin/catalog/products/[id]">) {
  const admin = await requireAdmin("catalog.edit");
  const id = Number((await params).id);
  const product = Number.isInteger(id)
    ? await db.product.findUnique({
        where: { id },
        include: { variants: { orderBy: { sortOrder: "asc" } }, combos: { orderBy: { sortOrder: "asc" } } },
      })
    : null;
  if (!product) notFound();

  const { secondLanguageCode, ...opts } = await loadProductFormOptions(product.id);
  const alt = ((product.translations as Record<string, { name?: string; description?: string }> | null) ?? {})[secondLanguageCode] ?? {};
  const saved = (await searchParams).saved === "1";

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Products", href: "/admin/catalog/products" }, { label: product.name }, { label: "Edit" }]}
        title="Edit Product"
        actions={
          <ButtonLink href={`/p/${product.slug}`} target="_blank" variant="secondary" icon={ArrowTopRightOnSquareIcon}>
            View on website
          </ButtonLink>
        }
      />
      {saved && <div className="mb-6"><Alert tone="green">Product saved.</Alert></div>}
      <ProductForm
        key={product.updatedAt.toISOString()}
        {...opts}
        product={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          categoryId: product.categoryId,
          description: product.description ?? "",
          nameAlt: alt.name ?? "",
          descriptionAlt: alt.description ?? "",
          isAvailable: product.isAvailable,
          isFeatured: product.isFeatured,
          isQuote: product.isQuote,
          requiresShipping: product.requiresShipping,
          allowsDesign: product.allowsDesign,
          hsnCode: product.hsnCode ?? "",
          gstRate: product.gstRate === null ? null : Number(product.gstRate),
          options: jsonArray(product.options, ProductOptionSchema),
          variants: product.variants.map((v) => ({
            options: (v.options as Record<string, string>) ?? {},
            sku: v.sku,
            price: v.price === null ? null : Number(v.price),
            mrp: v.mrp === null ? null : Number(v.mrp),
            stockQty: v.stockQty,
            weightGrams: v.weightGrams,
            image: v.image,
            isAvailable: v.isAvailable,
          })),
          customOptions: jsonArray(product.customOptions, CustomOptionSchema),
          quantityDiscounts: jsonArray(product.quantityDiscounts, QuantityDiscountSchema),
          combos: product.combos.map((c) => ({ productId: c.comboProductId, discount: Number(c.discount) })),
          image: product.image,
          gallery: Array.isArray(product.gallery) ? (product.gallery as string[]) : [],
        }}
      />
      {can(admin, "catalog.delete") && (
        <Card title="Delete product" description="Past orders keep their own copy of the name and price." className="mt-8">
          <DeleteButton action={deleteProduct.bind(null, product.id)} confirmText={`Delete "${product.name}"? This can't be undone.`} label="Delete product" />
        </Card>
      )}
    </>
  );
}
