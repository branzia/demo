/**
 * Every admin permission, grouped by admin section. A permission is
 * "{section}.{ability}", e.g. "orders.edit". Owner roles are never stored
 * against permissions: they pass every check.
 */

export const ABILITIES = { view: "View", edit: "Edit", delete: "Delete" } as const;
export type Ability = keyof typeof ABILITIES;

type Section = {
  label: string;
  help: string;
  /** ability → small caption under its checkbox (null = just the column heading) */
  abilities: Partial<Record<Ability, string | null>>;
};

export const SECTIONS = {
  orders: {
    label: "Orders",
    help: "Orders, proofs, payments and courier",
    abilities: { view: null, edit: "Status, proofs, payments" },
  },
  quotes: {
    label: "Quotes & enquiries",
    help: "Price requests from the website and social media",
    abilities: { view: null, edit: "Add & edit", delete: null },
  },
  customers: {
    label: "Customers",
    help: "Customer list, details and order history",
    abilities: { view: null, edit: null },
  },
  catalog: {
    label: "Catalog",
    help: "Products, categories and attributes",
    abilities: { view: null, edit: "Add & edit", delete: null },
  },
  coupons: {
    label: "Coupons",
    help: "Discount codes",
    abilities: { view: null, edit: "Add & edit", delete: null },
  },
  website: {
    label: "Website",
    help: "Testimonials and website content",
    abilities: { view: null, edit: "Add & edit", delete: null },
  },
  instagram: {
    label: "Instagram & Facebook",
    help: "Inbox, comments, contacts and automations",
    abilities: { view: "See & reply", edit: "Automations", delete: "Hide / delete comments" },
  },
  whatsapp: {
    label: "WhatsApp broadcasts",
    help: "Contacts, groups, templates, campaigns and reports",
    abilities: { view: "See reports", edit: "Contacts, campaigns & sending", delete: null },
  },
  settings: {
    label: "Settings",
    help: "General, emails, payments, delivery, phone alerts",
    abilities: { view: null, edit: "Change" },
  },
  ai: {
    label: "AI assistant",
    help: "Ask Claude or ChatGPT about orders, quotes, stock and broadcasts (read-only)",
    abilities: { view: "Use" },
  },
  team: {
    label: "Team",
    help: "Admin users and roles. Only Owners can make Owners.",
    abilities: { view: null, edit: "Add & edit", delete: null },
  },
} satisfies Record<string, Section>;

export type SectionKey = keyof typeof SECTIONS;
export type Permission = `${SectionKey}.${Ability}`;

export function permissionsForSection(section: SectionKey): Permission[] {
  return (Object.keys(SECTIONS[section].abilities) as Ability[]).map((a) => `${section}.${a}` as Permission);
}

export const ALL_PERMISSIONS: Permission[] = (Object.keys(SECTIONS) as SectionKey[]).flatMap(permissionsForSection);

export function isPermission(value: string): value is Permission {
  return (ALL_PERMISSIONS as string[]).includes(value);
}

export const OWNER_ROLE = "Owner";

/** Starting roles. The shop can change them or add its own in Team → Roles. */
export const DEFAULT_ROLES: Record<string, Permission[]> = {
  Manager: [
    "orders.view", "orders.edit",
    "quotes.view", "quotes.edit", "quotes.delete",
    "customers.view", "customers.edit",
    "catalog.view", "catalog.edit", "catalog.delete",
    "coupons.view", "coupons.edit", "coupons.delete",
    "website.view", "website.edit", "website.delete",
    "instagram.view", "instagram.edit", "instagram.delete",
    "whatsapp.view", "whatsapp.edit", "whatsapp.delete",
    "settings.view",
  ],
  Staff: [
    "orders.view", "orders.edit",
    "quotes.view", "quotes.edit",
    "customers.view",
    "catalog.view",
    "instagram.view",
    "whatsapp.view",
  ],
};
