import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { PageHeader } from "@/components/ui";
import { AdminForm } from "../admin-form";

export const metadata: Metadata = { title: "Add admin" };

export default async function NewAdminPage() {
  const me = await requireAdmin("team.edit");
  // Only Owners may hand out the Owner role.
  const roles = await db.role.findMany({ where: me.role.isOwner ? {} : { isOwner: false }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Team", href: "/admin/team/users" }, { label: "Admin users", href: "/admin/team/users" }, { label: "Create" }]} title="Create Admin user" />
      <AdminForm roles={roles} />
    </>
  );
}
