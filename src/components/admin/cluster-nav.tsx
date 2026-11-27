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
} from "@heroicons/react/24/outline";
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
};

export type ClusterItem = { label: string; href: string; icon: keyof typeof ICONS };

/**
 * A cluster (Catalog, Settings, Team): a sub-navigation list on the left and the
 * page content on the right, like Filament's sub-navigation at "start".
 */
export function ClusterLayout({ items, children }: { items: ClusterItem[]; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <nav aria-label="Section">
        <ul className="flex gap-1 overflow-x-auto lg:flex-col">
          {items.map((item) => {
            const active = pathname.startsWith(item.href);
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
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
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
