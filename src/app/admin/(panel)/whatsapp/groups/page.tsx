import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { PencilSquareIcon, RectangleGroupIcon, TrashIcon, UsersIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { deleteGroup, saveGroup } from "@/modules/whatsapp/admin-actions";
import { Field, Input, PageHeader, Table, Textarea } from "@/components/ui";
import { TableSearch } from "@/components/admin/list-toolbar";
import { ActionModal } from "@/components/admin/action-modal";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Groups" };

const date = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function GroupFields({ group }: { group?: { name: string; description: string | null } }) {
  const p = group ? "e" : "n";
  return (
    <>
      <Field label="Name" htmlFor={`${p}-gname`} required>
        <Input id={`${p}-gname`} name="name" maxLength={100} placeholder="Festival offer customers" defaultValue={group?.name ?? ""} required />
      </Field>
      <Field label="Description" htmlFor={`${p}-gdesc`}>
        <Textarea id={`${p}-gdesc`} name="description" rows={2} maxLength={500} className="min-h-0" defaultValue={group?.description ?? ""} />
      </Field>
    </>
  );
}

export default async function GroupsPage({ searchParams }: PageProps<"/admin/whatsapp/groups">) {
  const admin = await requireAdmin("whatsapp.view");
  const q = typeof (await searchParams).q === "string" ? String((await searchParams).q).trim() : "";
  const canEdit = can(admin, "whatsapp.edit");
  const canDelete = can(admin, "whatsapp.delete");
  const groups = await db.whatsAppGroup.findMany({ where: q ? { name: like(q) } : {}, orderBy: { name: "asc" }, include: { _count: { select: { contacts: true } } } });
  const eligibleCounts = await Promise.all(groups.map((g) => db.whatsAppContact.count({ where: { groups: { some: { id: g.id } }, consentStatus: "opted_in", isInvalid: false } })));

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Groups", href: "/admin/whatsapp/groups" }, { label: "List" }]}
        title="Groups"
        actions={
          canEdit && (
            <ActionModal label="New group" icon={<PlusIcon />} variant="primary" title="Create group" submitLabel="Create" action={saveGroup.bind(null, null)}>
              <GroupFields />
            </ActionModal>
          )
        }
      />
      <Table
        toolbar={<TableSearch q={q} />}
        head={["Name", <span key="c" className="block text-center">Contacts</span>, <span key="e" className="block text-center">Can receive offers</span>, "Created", ""]}
        empty={groups.length ? undefined : "No groups yet"}
        emptyText="Group contacts (e.g. “Regular buyers”, “Wholesale”) to send each group its own offers."
        emptyIcon={RectangleGroupIcon}
      >
        {groups.map((g, i) => (
          <tr key={g.id} className="transition hover:bg-gray-50">
            <td className="max-w-96 whitespace-normal">
              <span className="font-semibold">{g.name}</span>
              {g.description && <p className="text-gray-500">{g.description}</p>}
            </td>
            <td className="text-center">{g._count.contacts.toLocaleString("en-IN")}</td>
            <td className="text-center">{eligibleCounts[i].toLocaleString("en-IN")}</td>
            <td className="text-gray-600">{date.format(g.createdAt)}</td>
            <td>
              <div className="flex items-center justify-end gap-1">
                <Link href={`/admin/whatsapp/contacts?group=${g.id}`} title="See contacts" aria-label={`See contacts in ${g.name}`} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                  <UsersIcon className="size-5" />
                </Link>
                {canEdit && (
                  <ActionModal label="Edit" iconOnly icon={<PencilSquareIcon />} title={`Edit ${g.name}`} submitLabel="Save changes" action={saveGroup.bind(null, g.id)}>
                    <GroupFields group={g} />
                  </ActionModal>
                )}
                {canDelete && (
                  <ActionModal label="Delete" iconOnly icon={<TrashIcon />} title={`Delete ${g.name}`} description="The contacts stay: only the group is removed." submitLabel="Delete" submitVariant="danger" action={deleteGroup.bind(null, g.id)} triggerClassName="hover:text-red-600" />
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
