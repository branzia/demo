import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/20/solid";
import { CubeIcon, EyeSlashIcon as EyeSlashOutline, TagIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { ClusterLayout, CATALOG_NAV } from "@/components/admin/cluster-nav";
import { StatRow } from "@/components/admin/stat-tile";
import { TableSearch } from "@/components/admin/list-toolbar";
import { Badge, ButtonLink, PageHeader, Table } from "@/components/ui";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ searchParams }: PageProps<"/admin/catalog/categories">) {
  const admin = await requireAdmin("catalog.view");
  const q = String((await searchParams).q ?? "").trim();
  const [categories, hidden, products] = await Promise.all([
    db.category.findMany({
      where: q ? { name: like(q) } : {},
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: true } } },
    }),
    db.category.count({ where: { isActive: false } }),
    db.product.count(),
  ]);
  const canEdit = can(admin, "catalog.edit");

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Categories", href: "/admin/catalog/categories" }, { label: "List" }]}
        title="Categories"
        description="Group your products so customers find them quickly."
        actions={canEdit && <ButtonLink href="/admin/catalog/categories/new" icon={PlusIcon}>New category</ButtonLink>}
      />
      <ClusterLayout items={CATALOG_NAV}>
        <StatRow
          tiles={[
            { label: "Categories", icon: TagIcon, color: "teal", value: categories.length, sub: "Shown in the shop menu" },
            { label: "Hidden", icon: EyeSlashOutline, color: "amber", value: hidden, sub: hidden ? "Not on the website" : "All visible" },
            { label: "Products", icon: CubeIcon, color: "indigo", value: products, sub: "Across every category" },
          ]}
        />
        <Table toolbar={<TableSearch q={q} />} head={["", "Name", "Products", "Order", "Status"]} empty={categories.length ? undefined : "No categories found"}>
          {categories.map((c) => (
            <tr key={c.id} className="transition hover:bg-gray-50">
              <td className="w-16">
                {c.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.image} alt="" className="size-10 rounded-lg object-cover ring-1 ring-gray-950/5" />
                ) : (
                  <div className="size-10 rounded-lg bg-gray-100" />
                )}
              </td>
              <td className="whitespace-normal">
                {canEdit ? <Link href={`/admin/catalog/categories/${c.id}`} className="font-medium hover:text-primary-600">{c.name}</Link> : <span className="font-medium">{c.name}</span>}
                <p className="text-gray-500">/shop/{c.slug}</p>
              </td>
              <td>
                <Link href={`/admin/catalog/products?category=${c.id}`} className="text-primary-600 hover:underline">{c._count.products}</Link>
              </td>
              <td className="text-gray-500">{c.sortOrder}</td>
              <td>{c.isActive ? <Badge tone="green" icon={EyeIcon}>Visible</Badge> : <Badge icon={EyeSlashIcon}>Hidden</Badge>}</td>
            </tr>
          ))}
        </Table>
      </ClusterLayout>
    </>
  );
}
