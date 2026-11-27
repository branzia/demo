import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { SwatchIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { ClusterLayout, CATALOG_NAV } from "@/components/admin/cluster-nav";
import { StatRow } from "@/components/admin/stat-tile";
import { Badge, ButtonLink, PageHeader, Table } from "@/components/ui";

export const metadata: Metadata = { title: "Attributes" };

const TYPE_NAMES: Record<string, string> = { select: "Choice list", text: "Short text", textarea: "Long text", date: "Date", file: "File upload" };

export default async function AttributesPage() {
  const admin = await requireAdmin("catalog.view");
  const attributes = await db.attribute.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  const canEdit = can(admin, "catalog.edit");

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Attributes", href: "/admin/catalog/attributes" }, { label: "List" }]}
        title="Attributes"
        description="Questions you ask on many products — name to print, photo upload, gift wrap, delivery date."
        actions={canEdit && <ButtonLink href="/admin/catalog/attributes/new" icon={PlusIcon}>New attribute</ButtonLink>}
      />
      <ClusterLayout items={CATALOG_NAV}>
        <StatRow tiles={[{ label: "Attributes", icon: SwatchIcon, color: "teal", value: attributes.length, sub: `${attributes.filter((a) => a.isActive).length} active` }]} />
        <Table head={["Name", "Type", "Choices", "Status"]} empty={attributes.length ? undefined : "No attributes yet"}>
          {attributes.map((a) => (
            <tr key={a.id} className="transition hover:bg-gray-50">
              <td>{canEdit ? <Link href={`/admin/catalog/attributes/${a.id}`} className="font-medium hover:text-primary-600">{a.name}</Link> : <span className="font-medium">{a.name}</span>}</td>
              <td className="text-gray-500">{TYPE_NAMES[a.type]}{a.multiple && " (multiple)"}</td>
              <td className="whitespace-normal text-gray-500">{Array.isArray(a.values) && a.values.length ? (a.values as string[]).join(", ") : "—"}</td>
              <td>{a.isActive ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>}</td>
            </tr>
          ))}
        </Table>
      </ClusterLayout>
    </>
  );
}
