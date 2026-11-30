import {
  ChatBubbleBottomCenterTextIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  CreditCardIcon,
  CubeIcon,
  DocumentTextIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  HomeIcon,
  MegaphoneIcon,
  PhotoIcon,
  ShoppingBagIcon,
  TicketIcon,
  TruckIcon,
  UserGroupIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import type { Icon } from "@/components/ui";
import type { Permission } from "@/modules/team/permissions";
import type { SettingKey } from "@/modules/settings/defaults";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: Icon;
  /** URL prefix that marks the item active (defaults to href) */
  match?: string;
  permission?: Permission;
  /** hidden when this feature switch is off */
  feature?: SettingKey;
  external?: boolean;
};
export type NavGroup = { label?: string; items: NavItem[] };

/**
 * Admin sidebar, in the same order and groups as the original Filament panel.
 * Shared by the server layout (which decides what is visible) and the client sidebar (which renders it).
 */
export const ADMIN_NAV: NavGroup[] = [
  {
    items: [
      { key: "dashboard", label: "Dashboard", href: "/admin", icon: HomeIcon },
      { key: "catalog", label: "Catalog", href: "/admin/catalog/products", match: "/admin/catalog", icon: CubeIcon, permission: "catalog.view" },
      { key: "instagram", label: "Instagram & Facebook", href: "/admin/instagram", icon: ChatBubbleLeftRightIcon, permission: "instagram.view", feature: "feature_instagram" },
      { key: "whatsapp", label: "WhatsApp", href: "/admin/whatsapp", icon: MegaphoneIcon, permission: "whatsapp.view", feature: "feature_whatsapp" },
      { key: "website", label: "View website", href: "/", icon: GlobeAltIcon, external: true },
    ],
  },
  {
    label: "Sales",
    items: [
      { key: "orders", label: "Orders", href: "/admin/orders", icon: ShoppingBagIcon, permission: "orders.view" },
      { key: "quotes", label: "Quote Requests", href: "/admin/quotes", icon: DocumentTextIcon, permission: "quotes.view", feature: "feature_quotes" },
      { key: "customers", label: "Customers", href: "/admin/customers", icon: UsersIcon, permission: "customers.view" },
      { key: "coupons", label: "Coupons", href: "/admin/coupons", icon: TicketIcon, permission: "coupons.view" },
    ],
  },
  {
    label: "Website",
    items: [
      { key: "website-content", label: "Home & pages", href: "/admin/website", icon: PhotoIcon, permission: "settings.view" },
      { key: "testimonials", label: "Testimonials", href: "/admin/testimonials", icon: ChatBubbleBottomCenterTextIcon, permission: "website.view" },
      { key: "newsletter", label: "Newsletter", href: "/admin/newsletter", icon: EnvelopeIcon, permission: "website.view" },
    ],
  },
  {
    label: "Account",
    items: [
      { key: "settings", label: "Settings", href: "/admin/settings/general", match: "/admin/settings", icon: Cog6ToothIcon, permission: "settings.view" },
      { key: "payments", label: "Payments", href: "/admin/payments", icon: CreditCardIcon, permission: "settings.view" },
      { key: "shipping", label: "Shipping", href: "/admin/shipping", icon: TruckIcon, permission: "settings.view" },
      { key: "team", label: "Team", href: "/admin/team/users", match: "/admin/team", icon: UserGroupIcon, permission: "team.view" },
    ],
  },
];
