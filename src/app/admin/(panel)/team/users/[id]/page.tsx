import type { Metadata } from "next";
import { forbidden, notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { deleteAdmin } from "@/modules/team/team-actions";
import { Card, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { AdminForm } from "../admin-form";

export const metadata: Metadata = { title: "Edit admin" };

export default async function EditAdminPage({ params }: PageProps<"/admin/team/users/[id]">) {
  const me = await requireAdmin("team.edit");
  const id = Number((await params).id);
  const admin = Number.isInteger(id) ? await db.admin.findUnique({ where: { id }, include: { role: true } }) : null;
  if (!admin) notFound();
  if (admin.role.isOwner && !me.role.isOwner) forbidden();

  const roles = await db.role.findMany({ where: me.role.isOwner ? {} : { isOwner: false }, orderBy: { name: "asc" } });

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Team", href: "/admin/team/users" }, { label: "Admin users", href: "/admin/team/users" }, { label: admin.name }, { label: "Edit" }]} title="Edit Admin user" />
      <AdminForm
        admin={{ id: admin.id, name: admin.name, email: admin.email, phone: admin.phone, roleId: admin.roleId, isActive: admin.isActive }}
        roles={roles}
      />
      {can(me, "team.delete") && admin.id !== me.id && (
        <Card title="Delete admin" description="They will be signed out and can no longer sign in." className="mt-8">
          <DeleteButton action={deleteAdmin.bind(null, admin.id)} confirmText={`Delete ${admin.name}?`} label="Delete admin" />
        </Card>
      )}
    </>
  );
}
