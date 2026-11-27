"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatInr } from "@/modules/catalog/pricing";
import type { MenuCategory } from "@/modules/storefront/catalog";
import { ChevronDownIcon } from "./icons";

export type MegaLabels = {
  mm_categories: string;
  mm_count: string;
  mm_view_cat: string;
  mm_shop_all: string;
  mm_empty: string;
  mm_promo: string;
  from: string;
  get_quote: string;
};

const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/:(\w+)/g, (m, k) => (k in vars ? String(vars[k]) : m));

/**
 * The "Shop" item of the main menu.
 * Desktop: hover or the chevron opens a full-width panel with a category rail,
 * the hovered category's top products and a promo tile.
 * Phones (inside the collapsed menu): the chevron expands a plain category list.
 */
export function MegaMenu({
  label,
  active,
  categories,
  t,
}: {
  label: string;
  active: boolean;
  categories: MenuCategory[];
  t: MegaLabels;
}) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const show = () => {
    cancelClose();
    setOpen(true);
  };
  // A short delay lets the pointer cross the gap between the menu item and the panel.
  const hideSoon = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 160);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) =>
      root.current &&
      !root.current.contains(e.target as Node) &&
      setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);
  useEffect(() => cancelClose, []);

  const close = () => setOpen(false);
  const cat = categories[current] ?? categories[0];

  return (
    // Hover opens only for a mouse: on touch screens the chevron toggles, and a tap must not open-then-close.
    <div
      className={open ? "mm open" : "mm"}
      ref={root}
      onPointerEnter={(e) => e.pointerType === "mouse" && show()}
      onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
    >
      <div className="mm-trigger">
        <Link
          href="/#categories"
          className={active ? "on" : undefined}
          onClick={close}
        >
          {label}
        </Link>
        {categories.length > 0 && (
          <button
            type="button"
            className="mm-toggle"
            aria-expanded={open}
            aria-controls="mega-panel"
            aria-label={t.mm_categories}
            onClick={() => setOpen((o) => !o)}
          >
            <ChevronDownIcon />
          </button>
        )}
      </div>

      {categories.length > 0 && (
        <>
          {/* Phones: simple list inside the collapsed menu */}
          <ul className="mm-list">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/shop/${c.slug}`}>
                  <span>{c.label}</span>
                  <small>{c.count}</small>
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop: full-width panel */}
          <div className="mega" id="mega-panel">
            <div className="wrap mega-in">
              <div className="mega-rail">
                <p className="mega-kicker">{t.mm_categories}</p>
                <ul>
                  {categories.map((c, i) => (
                    <li key={c.id}>
                      <Link
                        href={`/shop/${c.slug}`}
                        className={i === current ? "on" : undefined}
                        onMouseEnter={() => setCurrent(i)}
                        onFocus={() => setCurrent(i)}
                        onClick={close}
                      >
                        <span
                          className="mega-thumb"
                          style={
                            c.image
                              ? { backgroundImage: `url("${c.image}")` }
                              : undefined
                          }
                          aria-hidden="true"
                        />
                        <span className="mega-cat">
                          <b>{c.label}</b>
                          <small>{fill(t.mm_count, { n: c.count })}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              {cat && (
                <div className="mega-main" key={cat.id}>
                  <div className="mega-head">
                    <div>
                      <h3>{cat.label}</h3>
                      {cat.blurb && <p>{cat.blurb}</p>}
                    </div>
                    <Link href={`/shop/${cat.slug}`} onClick={close}>
                      {fill(t.mm_view_cat, { name: cat.label })}
                    </Link>
                  </div>
                  {cat.products.length > 0 ? (
                    <div className="mega-grid">
                      {cat.products.map((p) => (
                        <Link
                          key={p.slug}
                          href={`/p/${p.slug}`}
                          className="mega-prod"
                          onClick={close}
                        >
                          <span
                            className="mega-prod-img"
                            style={
                              p.image
                                ? { backgroundImage: `url("${p.image}")` }
                                : undefined
                            }
                            aria-hidden="true"
                          />
                          <span className="mega-prod-name">{p.label}</span>
                          <span className="mega-prod-price">
                            {p.fromPrice !== null ? (
                              <>
                                {p.hasRange && <small>{t.from} </small>}
                                {formatInr(p.fromPrice)}
                              </>
                            ) : (
                              <small>{t.get_quote}</small>
                            )}
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="mega-empty">{t.mm_empty}</p>
                  )}
                </div>
              )}

              {cat && (
                <Link
                  href={`/shop/${cat.slug}`}
                  className="mega-promo"
                  onClick={close}
                  style={
                    cat.image
                      ? { backgroundImage: `url("${cat.image}")` }
                      : undefined
                  }
                >
                  <span className="mega-promo-in">
                    <small>{t.mm_promo}</small>
                    <b>{fill(t.mm_shop_all, { name: cat.label })}</b>
                    <span className="mega-promo-btn">→</span>
                  </span>
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
