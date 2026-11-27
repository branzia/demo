import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { deleteAttribute } from "@/modules/catalog/attribute-actions";
import { Card, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { AttributeForm } from "../attribute-form";

export const metadata: Metadata = { title: "Edit attribute" };

export default async function EditAttributePage({ params }: PageProps<"/admin/catalog/attributes/[id]">) {
  const admin = await requireAdmin("catalog.edit");
  const id = Number((await params).id);
  const a = Number.isInteger(id) ? await db.attribute.findUnique({ where: { id } }) : null;
  if (!a) notFound();

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Attributes", href: "/admin/catalog/attributes" }, { label: a.name }, { label: "Edit" }]} title="Edit Attribute" />
      <AttributeForm attribute={{ ...a, values: Array.isArray(a.values) ? (a.values as string[]) : [] }} />
      {can(admin, "catalog.delete") && (
        <Card title="Delete attribute" description="Products that already use it keep their copy of the question." className="mt-8">
          <DeleteButton action={deleteAttribute.bind(null, a.id)} confirmText={`Delete "${a.name}"?`} label="Delete attribute" />
        </Card>
      )}
    </>
  );
}
