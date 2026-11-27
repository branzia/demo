import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { PageHeader } from "@/components/ui";
import { AttributeForm } from "../attribute-form";

export const metadata: Metadata = { title: "New attribute" };

export default async function NewAttributePage() {
  await requireAdmin("catalog.edit");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Catalog", href: "/admin/catalog/products" }, { label: "Attributes", href: "/admin/catalog/attributes" }, { label: "Create" }]} title="Create Attribute" />
      <AttributeForm />
    </>
  );
}
