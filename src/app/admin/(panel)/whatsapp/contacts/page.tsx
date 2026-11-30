import type { Metadata } from "next";
import { PlusIcon } from "@heroicons/react/20/solid";
import {
  CheckCircleIcon,
  DocumentArrowUpIcon,
  ExclamationTriangleIcon,
  NoSymbolIcon,
  PencilSquareIcon,
  TrashIcon,
  UserGroupIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import type { WhatsAppConsent } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { bulkContacts, deleteContact, importCsvFile, importWebsiteCustomers, saveContact } from "@/modules/whatsapp/admin-actions";
import { CONSENT } from "@/modules/whatsapp/labels";
import { formatPhone } from "@/modules/whatsapp/phone";
import { Badge, Field, PageHeader, Select, Table, Textarea } from "@/components/ui";
import { StatRow } from "@/components/admin/stat-tile";
import { Tabs } from "@/components/admin/tabs";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { ActionModal } from "@/components/admin/action-modal";
import { Dropdown } from "@/components/admin/dropdown";
import { FilterMenu } from "@/components/admin/filter-menu";
import { RowCheckbox, SelectAll } from "@/components/admin/select-all";
import { ToneBadge } from "@/components/admin/whatsapp";
import { ago } from "@/components/admin/time";
import { ContactFields, ImportFields } from "./contact-fields";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Contacts" };

const BULK = "wa-contacts-bulk";
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const TABS: Record<string, { label: string; where: Prisma.WhatsAppContactWhereInput }> = {
  all: { label: "All", where: {} },
  eligible: { label: "Can receive offers", where: { consentStatus: "opted_in", isInvalid: false } },
  unknown: { label: "No permission yet", where: { consentStatus: "unknown" } },
  opted_out: { label: "Opted out", where: { consentStatus: "opted_out" } },
};

export default async function ContactsPage({ searchParams }: PageProps<"/admin/whatsapp/contacts">) {
  const admin = await requireAdmin("whatsapp.view");
  const sp = await searchParams;
  const q = one(sp.q)?.trim() ?? "";
  const tab = one(sp.tab) && one(sp.tab)! in TABS ? one(sp.tab)! : "all";
  const group = Number(one(sp.group)) || 0;
  const consent = (one(sp.consent) ?? "") as WhatsAppConsent | "";
  const invalid = one(sp.invalid) ?? "";
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);
  const canEdit = can(admin, "whatsapp.edit");
  const canDelete = can(admin, "whatsapp.delete");

  const digits = q.replace(/\D/g, "");
  const where: Prisma.WhatsAppContactWhereInput = {
    AND: [
      TABS[tab].where,
      q ? { OR: [{ name: like(q) }, ...(digits.length >= 3 ? [{ phoneE164: like(digits) }] : [])] } : {},
      group ? { groups: { some: { id: group } } } : {},
      consent && consent in CONSENT ? { consentStatus: consent } : {},
      invalid === "1" ? { isInvalid: true } : invalid === "0" ? { isInvalid: false } : {},
    ],
  };
  const [contacts, total, groups, all, eligible, optedOut, invalidCount, groupCount] = await Promise.all([
    db.whatsAppContact.findMany({ where, include: { groups: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage }),
    db.whatsAppContact.count({ where }),
    db.whatsAppGroup.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.whatsAppContact.count(),
    db.whatsAppContact.count({ where: TABS.eligible.where }),
    db.whatsAppContact.count({ where: TABS.opted_out.where }),
    db.whatsAppContact.count({ where: { isInvalid: true } }),
    db.whatsAppGroup.count(),
  ]);
  const filterParams = { group: group ? String(group) : undefined, consent: consent || undefined, invalid: invalid || undefined };
  const activeFilters = Object.values(filterParams).filter(Boolean).length;

  const link = (p: { page?: number; perPage?: number; tab?: string; noFilters?: boolean }) => {
    const params = new URLSearchParams();
    const t = p.tab ?? tab;
    if (t !== "all") params.set("tab", t);
    if (q) params.set("q", q);
    if (!p.noFilters) for (const [k, v] of Object.entries(filterParams)) if (v) params.set(k, v);
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const s = params.toString();
    return `/admin/whatsapp/contacts${s ? `?${s}` : ""}`;
  };
  const groupSelect = (idp: string) => (
    <Field label="Group" htmlFor={idp} required>
      <Select id={idp} name="groupId" required defaultValue="">
        <option value="" disabled>
          Select an option
        </option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Contacts", href: "/admin/whatsapp/contacts" }, { label: "List" }]}
        title="Contacts"
        description="People you can message on WhatsApp, with their permission for offers."
        actions={
          canEdit && (
            <>
              <Dropdown label="Import">
                <ActionModal
                  menuItem
                  label="Import CSV file"
                  icon={<DocumentArrowUpIcon />}
                  description="One row per person with a phone column; name is optional. Any other columns (city, product…) can be used in messages. Numbers without a country code are treated as Indian."
                  submitLabel="Import"
                  action={importCsvFile}
                >
                  <ImportFields groups={groups} withFile />
                </ActionModal>
                <ActionModal
                  menuItem
                  label="Import website customers"
                  icon={<UserGroupIcon />}
                  description="Adds every website customer who gave a phone number. They won’t get broadcasts until they are marked as opted in."
                  submitLabel="Import"
                  action={importWebsiteCustomers}
                >
                  <ImportFields groups={groups} withFile={false} />
                </ActionModal>
              </Dropdown>
              <ActionModal label="Add contact" icon={<PlusIcon />} variant="primary" slideOver title="Create contact" submitLabel="Create" action={saveContact.bind(null, null)}>
                <ContactFields groups={groups} />
              </ActionModal>
            </>
          )
        }
      />
      <div className="space-y-6">
        <StatRow
          tiles={[
            { label: "Contacts", icon: UsersIcon, color: "sky", value: all.toLocaleString("en-IN"), sub: `${groupCount} groups` },
            { label: "Can receive offers", icon: CheckCircleIcon, color: "teal", value: eligible.toLocaleString("en-IN"), progress: all ? (eligible / all) * 100 : 0, sub: all ? `${Math.round((eligible / all) * 100)}% of contacts` : "Opted in" },
            { label: "Opted out", icon: NoSymbolIcon, color: "rose", value: optedOut.toLocaleString("en-IN"), sub: "Never messaged" },
            { label: "Not on WhatsApp", icon: ExclamationTriangleIcon, color: "amber", value: invalidCount.toLocaleString("en-IN"), sub: "Skipped automatically" },
          ]}
        />
        <Tabs active={tab} tabs={Object.entries(TABS).map(([key, t]) => ({ key, label: t.label, href: link({ tab: key }) }))} />
        <Table
          toolbar={
            <>
              {canEdit && (
                <div className="me-auto">
                  <Dropdown label="Bulk actions" align="start">
                    <ActionModal menuItem selectionFrom={BULK} disabledText="Tick the contacts first." label="Add to group" icon={<UserPlusIcon />} submitLabel="Add" action={bulkContacts.bind(null, "addToGroup")}>
                      {groupSelect("b-add")}
                    </ActionModal>
                    <ActionModal menuItem selectionFrom={BULK} disabledText="Tick the contacts first." label="Remove from group" icon={<UserMinusIcon />} submitLabel="Remove" action={bulkContacts.bind(null, "removeFromGroup")}>
                      {groupSelect("b-remove")}
                    </ActionModal>
                    <ActionModal
                      menuItem
                      selectionFrom={BULK}
                      disabledText="Tick the contacts first."
                      label="Mark as opted in"
                      icon={<CheckCircleIcon />}
                      description="Only do this when these people agreed to receive WhatsApp messages from you. Anyone who opted out stays opted out."
                      submitLabel="Confirm"
                      action={bulkContacts.bind(null, "optIn")}
                    >
                      <Field label="How they agreed" htmlFor="b-note" required>
                        <Textarea id="b-note" name="note" rows={2} maxLength={500} className="min-h-0" required />
                      </Field>
                    </ActionModal>
                    <ActionModal menuItem selectionFrom={BULK} disabledText="Tick the contacts first." label="Opt out" icon={<NoSymbolIcon />} description="They will not receive any more broadcasts." submitLabel="Opt out" submitVariant="danger" action={bulkContacts.bind(null, "optOut")} />
                    {canDelete && (
                      <ActionModal menuItem selectionFrom={BULK} disabledText="Tick the contacts first." label="Delete selected" icon={<TrashIcon />} description="Are you sure you would like to do this?" submitLabel="Delete" submitVariant="danger" action={bulkContacts.bind(null, "delete")} />
                    )}
                  </Dropdown>
                </div>
              )}
              <TableSearch q={q} keep={{ tab: tab === "all" ? undefined : tab, ...filterParams }} />
              <FilterMenu active={activeFilters} keep={{ tab: tab === "all" ? undefined : tab, q: q || undefined }} resetHref={link({ noFilters: true })}>
                <Field label="Groups" htmlFor="f-group">
                  <Select id="f-group" name="group" defaultValue={group || ""}>
                    <option value="">All</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Permission" htmlFor="f-consent">
                  <Select id="f-consent" name="consent" defaultValue={consent}>
                    <option value="">All</option>
                    {(Object.keys(CONSENT) as WhatsAppConsent[]).map((k) => (
                      <option key={k} value={k}>
                        {CONSENT[k].label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Not on WhatsApp" htmlFor="f-invalid">
                  <Select id="f-invalid" name="invalid" defaultValue={invalid}>
                    <option value="">All</option>
                    <option value="1">Yes</option>
                    <option value="0">No</option>
                  </Select>
                </Field>
              </FilterMenu>
            </>
          }
          head={[...(canEdit ? [<SelectAll key="all" formId={BULK} />] : []), "Name", "Permission", "Groups", <span key="i" className="block text-center">Not on WhatsApp</span>, "Last reply", ""]}
          empty={contacts.length ? undefined : "No WhatsApp contacts yet"}
          emptyText="Add contacts one by one, import a CSV, or bring in your website customers."
          emptyIcon={UsersIcon}
          footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
        >
          {contacts.map((c) => (
            <tr key={c.id} className="transition hover:bg-gray-50">
              {canEdit && (
                <td className="w-4">
                  <RowCheckbox formId={BULK} value={c.id} />
                </td>
              )}
              <td>
                <span className="font-semibold">{c.name || <span className="text-gray-400">No name</span>}</span>
                <p className="text-gray-500">{formatPhone(c.phoneE164)}</p>
              </td>
              <td>
                <ToneBadge tone={CONSENT[c.consentStatus].tone}>{CONSENT[c.consentStatus].label}</ToneBadge>
              </td>
              <td>
                {c.groups.length ? (
                  <div className="flex flex-wrap gap-1">
                    {c.groups.slice(0, 3).map((g) => (
                      <Badge key={g.id}>{g.name}</Badge>
                    ))}
                    {c.groups.length > 3 && <span className="text-xs text-gray-500">+{c.groups.length - 3}</span>}
                  </div>
                ) : (
                  <span className="text-gray-400">—</span>
                )}
              </td>
              <td className="text-center">{c.isInvalid && <ExclamationTriangleIcon className="mx-auto size-5 text-red-500" aria-label="Not on WhatsApp" />}</td>
              <td className="text-gray-600">{c.lastInboundAt ? ago(c.lastInboundAt) : <span className="text-gray-400">—</span>}</td>
              <td>
                <div className="flex items-center justify-end gap-1">
                  {canEdit && (
                    <ActionModal label="Edit" iconOnly icon={<PencilSquareIcon />} slideOver title={`Edit ${c.name || formatPhone(c.phoneE164)}`} submitLabel="Save changes" action={saveContact.bind(null, c.id)}>
                      <ContactFields
                        groups={groups}
                        contact={{
                          name: c.name,
                          phone: c.phoneE164.slice(3),
                          consentStatus: c.consentStatus,
                          consentNote: c.consentNote,
                          isInvalid: c.isInvalid,
                          groupIds: c.groups.map((g) => g.id),
                          fields: Object.fromEntries(Object.entries((c.customFields ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)])),
                        }}
                      />
                    </ActionModal>
                  )}
                  {canDelete && <ActionModal label="Delete" iconOnly icon={<TrashIcon />} title={`Delete ${c.name || formatPhone(c.phoneE164)}`} description="Are you sure you would like to do this?" submitLabel="Delete" submitVariant="danger" action={deleteContact.bind(null, c.id)} triggerClassName="hover:text-red-600" />}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </div>
    </>
  );
}
