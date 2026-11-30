"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  ChatBubbleBottomCenterTextIcon,
  CubeIcon,
  DevicePhoneMobileIcon,
  EnvelopeIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SwatchIcon,
  TagIcon,
  UserGroupIcon,
  BuildingStorefrontIcon,
  HomeIcon,
  PhotoIcon,
  InboxIcon,
  ChatBubbleOvalLeftEllipsisIcon,
  UsersIcon,
  Squares2X2Icon,
  ChatBubbleLeftRightIcon,
  Bars3BottomLeftIcon,
  MegaphoneIcon,
  DocumentTextIcon,
  RectangleStackIcon,
  ClipboardDocumentListIcon,
  ChevronUpIcon,
  PaperAirplaneIcon,
  RectangleGroupIcon,
} from "@heroicons/react/24/outline";
import { useState } from "react";
import { cx, type Icon } from "@/components/ui";

const ICONS: Record<string, Icon> = {
  tag: TagIcon,
  cube: CubeIcon,
  swatch: SwatchIcon,
  store: BuildingStorefrontIcon,
  envelope: EnvelopeIcon,
  phone: DevicePhoneMobileIcon,
  sparkles: SparklesIcon,
  users: UserGroupIcon,
  shield: ShieldCheckIcon,
  chat: ChatBubbleBottomCenterTextIcon,
  home: HomeIcon,
  photo: PhotoIcon,
  inbox: InboxIcon,
  comment: ChatBubbleOvalLeftEllipsisIcon,
  contacts: UsersIcon,
  squares: Squares2X2Icon,
  dm: ChatBubbleLeftRightIcon,
  menu: Bars3BottomLeftIcon,
  megaphone: MegaphoneIcon,
  document: DocumentTextIcon,
  stack: RectangleStackIcon,
  log: ClipboardDocumentListIcon,
  plane: PaperAirplaneIcon,
  group: RectangleGroupIcon,
};

export type ClusterIcon = keyof typeof ICONS;

export type ClusterItem = {
  label: string;
  href: string;
  icon: keyof typeof ICONS;
  /** a collapsible group heading this item sits under (e.g. "Automation") */
  group?: string;
  /** active when the path starts with any of these (defaults to href) */
  match?: string[];
  /** small counter on the right, e.g. unread messages */
  badge?: number;
};

/**
 * A cluster (Catalog, Settings, Team): a sub-navigation list on the left and the
 * page content on the right, like Filament's sub-navigation at "start".
 */
export function ClusterLayout({ items, children }: { items: ClusterItem[]; children: ReactNode }) {
  const pathname = usePathname();
  const [closed, setClosed] = useState<string[]>([]);
  const isActive = (item: ClusterItem) => (item.match ?? [item.href]).some((m) => pathname === m || pathname.startsWith(`${m}/`));
  const groups: { label?: string; items: ClusterItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.label === item.group) last.items.push(item);
    else groups.push({ label: item.group, items: [item] });
  }

  const link = (item: ClusterItem) => {
    const active = isActive(item);
    const IconCmp = ICONS[item.icon];
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          className={cx(
            "flex items-center gap-x-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition duration-75",
            active ? "bg-gray-100 text-primary-600" : "text-gray-700 hover:bg-gray-100",
          )}
        >
          <IconCmp className={cx("size-6", active ? "text-primary-600" : "text-gray-400")} aria-hidden />
          <span className="flex-1">{item.label}</span>
          {item.badge ? <span className="rounded-md bg-primary-50 px-1.5 py-0.5 text-xs font-semibold text-primary-700 ring-1 ring-primary-600/10">{item.badge}</span> : null}
        </Link>
      </li>
    );
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <nav aria-label="Section" className="flex gap-6 overflow-x-auto lg:flex-col lg:gap-7">
        {groups.map((g, i) => (
          <div key={g.label ?? i}>
            {g.label && (
              <button
                type="button"
                onClick={() => setClosed((c) => (c.includes(g.label!) ? c.filter((x) => x !== g.label) : [...c, g.label!]))}
                className="mb-2 hidden w-full items-center justify-between px-2 text-sm font-medium text-gray-500 lg:flex"
              >
                {g.label}
                <ChevronUpIcon className={cx("size-5 text-gray-400 transition", closed.includes(g.label) && "rotate-180")} />
              </button>
            )}
            {!(g.label && closed.includes(g.label)) && <ul className="flex gap-1 lg:flex-col">{g.items.map(link)}</ul>}
          </div>
        ))}
      </nav>
      <div className="min-w-0 space-y-6">{children}</div>
    </div>
  );
}

export const CATALOG_NAV: ClusterItem[] = [
  { label: "Categories", href: "/admin/catalog/categories", icon: "tag" },
  { label: "Products", href: "/admin/catalog/products", icon: "cube" },
  { label: "Attributes", href: "/admin/catalog/attributes", icon: "swatch" },
];

export const SETTINGS_NAV: ClusterItem[] = [
  { label: "General", href: "/admin/settings/general", icon: "store" },
  { label: "Emails", href: "/admin/settings/emails", icon: "envelope" },
  { label: "Mobile app", href: "/admin/settings/mobile-app", icon: "phone" },
  { label: "AI assistant", href: "/admin/settings/ai-assistant", icon: "sparkles" },
];

export const TEAM_NAV: ClusterItem[] = [
  { label: "Admin users", href: "/admin/team/users", icon: "users" },
  { label: "Roles", href: "/admin/team/roles", icon: "shield" },
];

