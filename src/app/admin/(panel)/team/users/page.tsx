import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { ShieldCheckIcon, UserGroupIcon, UserMinusIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { ClusterLayout, TEAM_NAV } from "@/components/admin/cluster-nav";
import { StatRow } from "@/components/admin/stat-tile";
import { Badge, ButtonLink, PageHeader, Table } from "@/components/ui";

export const metadata: Metadata = { title: "Admin users" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function AdminUsersPage() {
  const me = await requireAdmin("team.view");
  const admins = await db.admin.findMany({ orderBy: { name: "asc" }, include: { role: true } });
  const canEdit = can(me, "team.edit");
  const owners = admins.filter((a) => a.role.isOwner).length;
  const off = admins.filter((a) => !a.isActive).length;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Team", href: "/admin/team/users" }, { label: "Admin users", href: "/admin/team/users" }, { label: "List" }]}
        title="Admin users"
        description="People who can sign in to this admin panel, and what each of them can do."
        actions={canEdit && <ButtonLink href="/admin/team/users/new" icon={PlusIcon}>Add admin</ButtonLink>}
      />
      <ClusterLayout items={TEAM_NAV}>
        <StatRow
          tiles={[
            { label: "Admins", icon: UserGroupIcon, color: "teal", value: admins.length, sub: "Can sign in" },
            { label: "Owners", icon: ShieldCheckIcon, color: "indigo", value: owners, sub: "Full access" },
            { label: "Switched off", icon: UserMinusIcon, color: "amber", value: off, sub: off ? "Can't sign in" : "Everyone is active" },
          ]}
        />
        <Table head={["Name", "Email", "Role", "Status", "Last sign-in"]}>
          {admins.map((a) => {
            const editable = canEdit && (!a.role.isOwner || me.role.isOwner);
            return (
              <tr key={a.id} className="transition hover:bg-gray-50">
                <td>
                  <div className="flex items-center gap-3">
                    <span className="grid size-8 place-items-center rounded-full bg-gray-950 text-xs font-semibold text-white">
                      {a.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                    </span>
                    {editable ? <Link href={`/admin/team/users/${a.id}`} className="font-medium hover:text-primary-600">{a.name}</Link> : <span className="font-medium">{a.name}</span>}
                    {a.id === me.id && <span className="text-xs text-gray-400">(you)</span>}
                  </div>
                </td>
                <td className="text-gray-500">{a.email}</td>
                <td><Badge tone={a.role.isOwner ? "brand" : "gray"}>{a.role.name}</Badge></td>
                <td>{a.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Off</Badge>}</td>
                <td className="text-gray-500">{a.lastLoginAt ? dateFmt.format(a.lastLoginAt) : "Never"}</td>
              </tr>
            );
          })}
        </Table>
      </ClusterLayout>
    </>
  );
}
