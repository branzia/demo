"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS = {
  "/account": "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  "/account/orders": "M6 2h12l2 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6zM4 6h16M9 10a3 3 0 0 0 6 0",
  "/account/addresses": "M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  "/account/offers": "M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01",
  "/account/profile": "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
} as const;

export type AccountNavItem = { href: keyof typeof ICONS; label: string; badge?: number };

function Icon({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function AccountNav({ items, label, logout, logoutLabel }: { items: AccountNavItem[]; label: string; logout: () => Promise<void>; logoutLabel: string }) {
  const pathname = usePathname();
  const isOn = (href: string) => (href === "/account" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));
  return (
    <nav className="acc-nav" aria-label={label}>
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={isOn(i.href) ? "on" : undefined} aria-current={isOn(i.href) ? "page" : undefined}>
          <Icon d={ICONS[i.href]} />
          <span>{i.label}</span>
          {i.badge ? <em>{i.badge}</em> : null}
        </Link>
      ))}
      <form action={logout} className="acc-logout-form">
        <button className="acc-logout">
          <Icon d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          <span>{logoutLabel}</span>
        </button>
      </form>
    </nav>
  );
}
