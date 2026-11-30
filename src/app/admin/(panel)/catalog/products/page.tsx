import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { CheckCircleIcon, StarIcon as StarSolid, XCircleIcon } from "@heroicons/react/20/solid";
import { CubeIcon, NoSymbolIcon, StarIcon, TrophyIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { formatInr } from "@/modules/catalog/pricing";
import { topProducts } from "@/modules/insights/shop-insights";
import { ClusterLayout, CATALOG_NAV } from "@/components/admin/cluster-nav";
import { StatRow } from "@/components/admin/stat-tile";
import { Tabs } from "@/components/admin/tabs";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { Badge, ButtonLink, PageHeader, Table } from "@/components/ui";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Products" };

const TAB_WHERE: Record<string, Prisma.ProductWhereInput> = {
  all: {},
  available: { isAvailable: true },
  unavailable: { isAvailable: false },
  featured: { isFeatured: true },
  quote: { OR: [{ isQuote: true }, { minPrice: null }] },
};

export default async function ProductsPage({ searchParams }: PageProps<"/admin/catalog/products">) {
  const admin = await requireAdmin("catalog.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const tab = typeof sp.tab === "string" && sp.tab in TAB_WHERE ? sp.tab : "all";
  const categoryId = Number(sp.category) || undefined;
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);

  const where: Prisma.ProductWhereInput = {
    ...TAB_WHERE[tab],
    ...(categoryId && { categoryId }),
    ...(q && { AND: [{ OR: [{ name: like(q) }, { variants: { some: { sku: like(q) } } }] }] }),
  };

  const [products, total, all, unavailable, featured, categories, best] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * perPage,
      take: perPage,
      include: { category: { select: { name: true } }, _count: { select: { variants: true } } },
    }),
    db.product.count({ where }),
    db.product.count(),
    db.product.count({ where: { isAvailable: false } }),
    db.product.count({ where: { isFeatured: true } }),
    db.category.count(),
    topProducts(1),
  ]);
  const canEdit = can(admin, "catalog.edit");

  const link = (p: { page?: number; perPage?: number; tab?: string }) => {
    const params = new URLSearchParams();
    const t = p.tab ?? tab;
    if (t !== "all") params.set("tab", t);
    if (q) params.set("q", q);
    if (categoryId) params.set("category", String(categoryId));
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const s = params.toString();
    return `/admin/catalog/products${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Products", href: "/admin/catalog/products" }, { label: "List" }]}
        title="Products"
        description="Everything you sell — photos, prices and the choices customers make."
        actions={canEdit && <ButtonLink href="/admin/catalog/products/new" icon={PlusIcon}>Add product</ButtonLink>}
      />
      <ClusterLayout items={CATALOG_NAV}>
        <StatRow
          tiles={[
            { label: "Products", icon: CubeIcon, color: "teal", value: all, sub: `${categories} ${categories === 1 ? "category" : "categories"}` },
            { label: "Unavailable", icon: NoSymbolIcon, color: "amber", value: unavailable, sub: unavailable > 0 ? "Can't be ordered" : "Everything can be ordered" },
            { label: "Featured", icon: StarIcon, color: "indigo", value: featured, sub: "On your home page" },
            { label: "Best seller", icon: TrophyIcon, color: "sky", value: best[0] ? `${best[0].lines} sold` : "—", sub: best[0]?.name.slice(0, 28) ?? "This month" },
          ]}
        />
        <Tabs
          active={tab}
          tabs={[
            { key: "all", label: "All", href: link({ tab: "all" }) },
            { key: "available", label: "Available", href: link({ tab: "available" }) },
            { key: "unavailable", label: "Unavailable", href: link({ tab: "unavailable" }), badge: unavailable || null },
            { key: "featured", label: "Featured", href: link({ tab: "featured" }), icon: StarSolid },
            { key: "quote", label: "Price on request", href: link({ tab: "quote" }) },
          ]}
        />
        <Table
          toolbar={<TableSearch q={q} keep={{ tab: tab === "all" ? undefined : tab, category: categoryId ? String(categoryId) : undefined }} />}
          head={["", "Name", "Price", "Variants", "Custom options", "Status", "Featured"]}
          empty={products.length ? undefined : "No products found"}
          footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
        >
          {products.map((p) => {
            const options = Array.isArray(p.customOptions) ? p.customOptions.length : 0;
            const href = canEdit ? `/admin/catalog/products/${p.id}` : undefined;
            const single = p.minPrice !== null && Number(p.minPrice) === Number(p.maxPrice);
            return (
              <tr key={p.id} className="transition hover:bg-gray-50">
                <td className="w-16">
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image} alt="" className="size-10 rounded-lg object-cover ring-1 ring-gray-950/5" loading="lazy" />
                  ) : (
                    <div className="size-10 rounded-lg bg-gray-100" />
                  )}
                </td>
                <td className="whitespace-normal">
                  {href ? <Link href={href} className="font-medium hover:text-primary-600">{p.name}</Link> : <span className="font-medium">{p.name}</span>}
                  <p className="text-gray-500">{p.category.name}</p>
                </td>
                <td>
                  {p.isQuote || p.minPrice === null ? (
                    <Badge tone="amber">On request</Badge>
                  ) : single ? (
                    formatInr(p.minPrice)
                  ) : (
                    `From ${formatInr(p.minPrice)}`
                  )}
                </td>
                <td className="text-gray-500">{p._count.variants > 1 ? p._count.variants : "—"}</td>
                <td className="text-gray-500">{options || "—"}</td>
                <td>{p.isAvailable ? <Badge tone="green" icon={CheckCircleIcon}>Available</Badge> : <Badge tone="gray" icon={XCircleIcon}>Unavailable</Badge>}</td>
                <td>{p.isFeatured ? <StarSolid className="size-5 text-amber-400" aria-label="Featured" /> : <span className="text-gray-300">—</span>}</td>
              </tr>
            );
          })}
        </Table>
      </ClusterLayout>
    </>
  );
}
