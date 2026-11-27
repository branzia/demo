import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { PageHeader } from "@/components/ui";
import { RoleForm } from "../role-form";

export const metadata: Metadata = { title: "Create role" };

export default async function NewRolePage() {
  await requireAdmin("team.edit");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Team", href: "/admin/team/users" }, { label: "Roles", href: "/admin/team/roles" }, { label: "Create" }]} title="Create Role" />
      <RoleForm />
    </>
  );
}
