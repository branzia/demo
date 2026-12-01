"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CartIcon, UserIcon } from "./icons";
import { MegaMenu, type MegaLabels } from "./mega-menu";
import type { MenuCategory } from "@/modules/storefront/catalog";

type NavLink = { href: string; label: string };

/** Sticky header: wordmark, main menu with the shop mega menu (collapses on phones), language switch, account and cart. */
export function StoreHeader({
  brand,
  links,
  lang,
  account,
  cart,
  menuLabel,
  mega,
  stylePreview,
}: {
  brand: ReactNode;
  links: NavLink[];
  lang: { href: string; label: string; code: string } | null;
  account: { href: string; label: string; aria: string };
  cart: { count: number; aria: string };
  menuLabel: string;
  stylePreview?: ReactNode;
  /** categories and labels for the mega menu under the shop link */
  mega: { categories: MenuCategory[]; t: MegaLabels };
}) {
  const pathname = usePathname();
  // The menu belongs to the page it was opened on, so it closes by itself after navigating.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean | ((o: boolean) => boolean)) =>
    setOpenOn((typeof value === "function" ? value(open) : value) ? pathname : null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpenOn(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isOn = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/") || (href === "/shop" && pathname.startsWith("/p/"));

  return (
    <header className="header" ref={ref}>
      <div className="wrap header-in">
        <Link href="/" className="brand">
          {brand}
        </Link>

        <nav className={open ? "nav open" : "nav"} aria-label="Main">
          {links.map((l) =>
            l.href === "/shop" ? (
              <MegaMenu key={l.href} label={l.label} active={isOn(l.href)} categories={mega.categories} t={mega.t} />
            ) : (
              <Link key={l.href} href={l.href} className={isOn(l.href) ? "on" : undefined}>
                {l.label}
              </Link>
            ),
          )}
        </nav>

        <div className="header-actions">
          {stylePreview}
          {lang && (
            <a href={lang.href} className="lang-btn" lang={lang.code}>
              {lang.label}
            </a>
          )}
          <Link href={account.href} className="acct-btn" aria-label={account.aria}>
            <UserIcon />
            <span>{account.label}</span>
          </Link>
          <Link href="/cart" className="cart-btn" aria-label={cart.aria}>
            <CartIcon />
            {cart.count > 0 && <span className="badge">{cart.count}</span>}
          </Link>
          <button type="button" className="menu-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={menuLabel}>
            ☰
          </button>
        </div>
      </div>
    </header>
  );
}
