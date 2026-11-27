"use client";

import { useEffect, useMemo, useState } from "react";
import { formatInr } from "@/modules/catalog/pricing";
import type { ProductCard as Card } from "@/modules/storefront/catalog";
import { ProductCard, type CardLabels } from "@/components/store/product-card";
import { ChevronDownIcon, GridIcon, ListIcon } from "@/components/store/icons";

export type ShopText = Required<CardLabels> & {
  search_ph: string;
  search_aria: string;
  sort_by: string;
  sort_aria: string;
  sort_rec: string;
  sort_pop: string;
  sort_asc: string;
  sort_desc: string;
  sort_off: string;
  sort_az: string;
  sort_za: string;
  view_aria: string;
  grid_view: string;
  list_view: string;
  count: string;
  no_match: string;
  clear_filters: string;
  or: string;
  ask_us_wa: string;
  no_match_tail: string;
  sf_filters: string;
  sf_clear_all: string;
  sf_price: string;
  sf_min: string;
  sf_max: string;
  sf_avail: string;
  sf_in_stock: string;
  sf_on_sale: string;
  sf_more: string;
  sf_less: string;
  sf_show: string;
  sf_close: string;
  sf_remove: string;
};

/** The page's query string, as Next.js hands it to a page. */
export type ShopParams = Record<string, string | string[] | undefined>;

const SORTS = ["rec", "pop", "asc", "desc", "off", "az", "za"] as const;
type Sort = (typeof SORTS)[number];
type Picks = Record<string, string[]>;
type Facet = { name: string; values: string[] };
const VIEW_KEY = "bz_view";
const OPT = "opt."; // query key prefix for option filters: ?opt.Size=M&opt.Size=L
const SHOW_VALUES = 6;
const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL"];

const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const first = (v: string | string[] | undefined) => list(v)[0] ?? "";

/** Sizes in size order, numbers in number order, anything else in the order products list them. */
function sortValues(values: string[]) {
  const up = values.map((v) => v.toUpperCase());
  if (up.every((v) => SIZE_ORDER.includes(v))) return [...values].sort((a, b) => SIZE_ORDER.indexOf(a.toUpperCase()) - SIZE_ORDER.indexOf(b.toUpperCase()));
  if (values.every((v) => v.trim() !== "" && !Number.isNaN(Number(v)))) return [...values].sort((a, b) => Number(a) - Number(b));
  return values;
}

/** Every option (Size, Colour…) the products here have, with at least two values to choose between. */
function buildFacets(cards: Card[]): Facet[] {
  const map = new Map<string, string[]>();
  for (const c of cards)
    for (const [name, values] of Object.entries(c.facets)) {
      const all = map.get(name) ?? [];
      for (const v of values) if (!all.includes(v)) all.push(v);
      map.set(name, all);
    }
  return [...map].filter(([, v]) => v.length > 1).map(([name, values]) => ({ name, values: sortValues(values) }));
}

/** Slider limits: the cheapest and dearest price, rounded out to a step that suits the spread. */
function priceBounds(cards: Card[]) {
  const prices = cards.flatMap((c) => (c.fromPrice === null ? [] : [c.fromPrice]));
  if (prices.length < 2) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min;
  const step = span <= 1000 ? 10 : span <= 10000 ? 50 : span <= 100000 ? 500 : 1000;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  return hi > lo ? { lo, hi, step } : null;
}

const fill = (text: string, n: number | string) => text.replace(":n", String(n));
const isColour = (name: string) => /colou?r/i.test(name);

/**
 * Category listing with a filter sidebar (price slider, Size/Colour/… built from
 * the products' own options, availability), search, sort and grid/list.
 * Everything runs in the browser; the choices are kept in the URL so a filtered
 * page can be shared or reloaded.
 */
export function ShopFilter({ cards, t, waHref, init }: { cards: Card[]; t: ShopText; waHref: string; init: ShopParams }) {
  const facets = useMemo(() => buildFacets(cards), [cards]);
  const bounds = useMemo(() => priceBounds(cards), [cards]);
  const anySale = cards.some((c) => c.discount > 0);
  const anyOut = cards.some((c) => !c.available || c.soldOut);

  const [q, setQ] = useState(() => first(init.q));
  const [sort, setSort] = useState<Sort>(() => (SORTS as readonly string[]).includes(first(init.sort)) ? (first(init.sort) as Sort) : "rec");
  const [price, setPrice] = useState<[number, number] | null>(() => {
    const [a, b] = first(init.price).split("-").map(Number);
    if (!bounds || !Number.isFinite(a) || !Number.isFinite(b) || a > b) return null;
    const lo = Math.max(bounds.lo, a);
    const hi = Math.min(bounds.hi, b);
    return lo === bounds.lo && hi === bounds.hi ? null : [lo, hi];
  });
  const [picks, setPicks] = useState<Picks>(() => {
    const out: Picks = {};
    for (const f of facets) {
      const chosen = list(init[OPT + f.name]).filter((v) => f.values.includes(v));
      if (chosen.length) out[f.name] = chosen;
    }
    return out;
  });
  const [inStock, setInStock] = useState(() => first(init.stock) === "1");
  const [onSale, setOnSale] = useState(() => first(init.sale) === "1");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    try {
      // restore the visitor's last choice after hydration
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(VIEW_KEY) === "list") setView("list");
    } catch {}
  }, []);
  const changeView = (v: "grid" | "list") => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };

  // Keep the choices in the address bar (no navigation, no server round trip).
  useEffect(() => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("q", q.trim());
    if (sort !== "rec") qs.set("sort", sort);
    if (price) qs.set("price", `${price[0]}-${price[1]}`);
    for (const [name, values] of Object.entries(picks)) for (const v of values) qs.append(OPT + name, v);
    if (inStock) qs.set("stock", "1");
    if (onSale) qs.set("sale", "1");
    const next = qs.size ? `?${qs}` : window.location.pathname;
    if (next !== window.location.search) window.history.replaceState(null, "", next);
  }, [q, sort, price, picks, inStock, onSale]);

  // The phone drawer locks the page behind it and closes on Escape.
  useEffect(() => {
    if (!drawer) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  const searched = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? cards.filter((c) => `${c.label} ${c.altLabel ?? ""} ${c.category} ${c.description}`.toLowerCase().includes(needle)) : cards;
  }, [cards, q]);

  /** Does a card pass every filter, optionally ignoring one (for that filter's own counts)? */
  const passes = (c: Card, skip?: string) => {
    if (price && skip !== "price" && (c.fromPrice === null || c.fromPrice < price[0] || c.fromPrice > price[1])) return false;
    if (inStock && skip !== "stock" && (!c.available || c.soldOut)) return false;
    if (onSale && skip !== "sale" && c.discount <= 0) return false;
    for (const [name, values] of Object.entries(picks)) {
      if (name === skip || values.length === 0) continue;
      if (!values.some((v) => c.facets[name]?.includes(v))) return false;
    }
    return true;
  };

  const visible = useMemo(() => {
    let out = searched.filter((c) => passes(c));
    const quoteLast = (a: Card, b: Card) => Number(a.fromPrice === null) - Number(b.fromPrice === null);
    if (sort === "asc") out = [...out].sort((a, b) => quoteLast(a, b) || (a.fromPrice ?? 0) - (b.fromPrice ?? 0));
    if (sort === "desc") out = [...out].sort((a, b) => quoteLast(a, b) || (b.fromPrice ?? 0) - (a.fromPrice ?? 0));
    if (sort === "off") out = [...out].sort((a, b) => b.discount - a.discount);
    if (sort === "az") out = [...out].sort((a, b) => a.label.localeCompare(b.label));
    if (sort === "za") out = [...out].sort((a, b) => b.label.localeCompare(a.label));
    if (sort === "pop") out = [...out].sort((a, b) => Number(b.featured) - Number(a.featured));
    return out.map((c) => c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searched, sort, price, picks, inStock, onSale]);

  const toggle = (name: string, value: string) =>
    setPicks((p) => {
      const cur = p[name] ?? [];
      const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
      const out = { ...p, [name]: next };
      if (next.length === 0) delete out[name];
      return out;
    });

  const clearAll = () => {
    setPrice(null);
    setPicks({});
    setInStock(false);
    setOnSale(false);
    setQ("");
  };

  // Active filters, shown as removable chips above the products.
  const active: { key: string; label: string; remove: () => void }[] = [
    ...(price ? [{ key: "price", label: `${formatInr(price[0])} – ${formatInr(price[1])}`, remove: () => setPrice(null) }] : []),
    ...Object.entries(picks).flatMap(([name, values]) => values.map((v) => ({ key: `${name}=${v}`, label: `${name}: ${v}`, remove: () => toggle(name, v) }))),
    ...(inStock ? [{ key: "stock", label: t.sf_in_stock, remove: () => setInStock(false) }] : []),
    ...(onSale ? [{ key: "sale", label: t.sf_on_sale, remove: () => setOnSale(false) }] : []),
  ];

  const panel = (
    <div className="sf-panel">
      <div className="sf-head">
        <h4>{t.sf_filters}</h4>
        {active.length > 0 && (
          <button type="button" className="sf-clear" onClick={clearAll}>
            {t.sf_clear_all}
          </button>
        )}
      </div>

      {bounds && <PriceFilter bounds={bounds} value={price} onChange={setPrice} t={t} />}

      {facets.map((f) => (
        <FacetFilter
          key={f.name}
          facet={f}
          chosen={picks[f.name] ?? []}
          count={(v) => searched.filter((c) => passes(c, f.name) && c.facets[f.name]?.includes(v)).length}
          onToggle={(v) => toggle(f.name, v)}
          t={t}
        />
      ))}

      {(anyOut || anySale) && (
        <Section title={t.sf_avail}>
          {anyOut && (
            <Check
              label={t.sf_in_stock}
              checked={inStock}
              count={searched.filter((c) => passes(c, "stock") && c.available && !c.soldOut).length}
              onChange={() => setInStock((v) => !v)}
            />
          )}
          {anySale && (
            <Check
              label={t.sf_on_sale}
              checked={onSale}
              count={searched.filter((c) => passes(c, "sale") && c.discount > 0).length}
              onChange={() => setOnSale((v) => !v)}
            />
          )}
        </Section>
      )}
    </div>
  );

  return (
    <section className="wrap grid gap-7 py-8 lg:grid-cols-[264px_minmax(0,1fr)]">
      {/* Desktop: sticky sidebar */}
      <aside className="card hidden self-start p-5 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">{panel}</aside>

      {/* Phones: slide-in drawer */}
      <div className={`sf-drawer lg:hidden ${drawer ? "open" : ""}`} aria-hidden={!drawer} inert={!drawer}>
        <button type="button" className="sf-scrim" aria-label={t.sf_close} onClick={() => setDrawer(false)} tabIndex={-1} />
        <div className="sf-sheet" role="dialog" aria-modal="true" aria-label={t.sf_filters}>
          <div className="sf-sheet-body">{panel}</div>
          <div className="sf-sheet-foot">
            <button type="button" className="btn btn-primary w-full" onClick={() => setDrawer(false)}>
              {fill(t.sf_show, visible.length)}
            </button>
          </div>
        </div>
      </div>

      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="input min-w-0 flex-[1_1_100%] rounded-full! sm:flex-1"
            placeholder={t.search_ph}
            aria-label={t.search_aria}
          />
          <button type="button" className="sf-open lg:hidden" onClick={() => setDrawer(true)} aria-expanded={drawer}>
            <FilterIcon /> {t.sf_filters}
            {active.length > 0 && <span className="sf-badge">{active.length}</span>}
          </button>
          <label className="flex flex-1 items-center gap-2 sm:flex-none">
            <span className="hidden text-sm font-bold text-muted sm:inline">{t.sort_by}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="input w-full rounded-full! sm:w-auto" aria-label={t.sort_aria}>
              {SORTS.filter((v) => v !== "off" || anySale).map((v) => (
                <option key={v} value={v}>
                  {t[`sort_${v}`]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex overflow-hidden rounded-full border border-line bg-card" role="group" aria-label={t.view_aria}>
            {(["grid", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => changeView(v)}
                className={`px-3 py-2.5 ${view === v ? "bg-secondary text-white" : "text-muted"}`}
                aria-label={v === "grid" ? t.grid_view : t.list_view}
                aria-pressed={view === v}
                title={v === "grid" ? t.grid_view : t.list_view}
              >
                {v === "grid" ? <GridIcon /> : <ListIcon />}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="mr-1 text-sm text-muted">{fill(t.count, visible.length)}</p>
          {active.map((a) => (
            <button key={a.key} type="button" className="sf-active" onClick={a.remove} aria-label={`${t.sf_remove}: ${a.label}`}>
              {a.label} <span aria-hidden="true">×</span>
            </button>
          ))}
          {active.length > 1 && (
            <button type="button" className="sf-clear" onClick={clearAll}>
              {t.sf_clear_all}
            </button>
          )}
        </div>

        <div className={`grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 ${view === "list" ? "is-list grid-cols-1! md:grid-cols-1!" : ""}`}>
          {cards.map((c) => {
            const order = visible.indexOf(c.id);
            return <ProductCard key={c.id} p={c} t={t} hidden={order === -1} style={{ order }} />;
          })}
        </div>

        {visible.length === 0 && (
          <p className="p-6 text-center">
            {t.no_match}{" "}
            <button type="button" className="font-bold text-secondary underline" onClick={clearAll}>
              {t.clear_filters}
            </button>{" "}
            {t.or}{" "}
            <a className="font-bold text-wa underline" href={waHref} target="_blank" rel="noopener">
              {t.ask_us_wa}
            </a>
            {t.no_match_tail}
          </p>
        )}
      </div>
    </section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="sf-sec" open>
      <summary>
        {title} <ChevronDownIcon />
      </summary>
      <div className="sf-sec-body">{children}</div>
    </details>
  );
}

function Check({ label, checked, count, onChange, swatch }: { label: string; checked: boolean; count: number; onChange: () => void; swatch?: string }) {
  return (
    <label className={`sf-check ${count === 0 && !checked ? "is-empty" : ""}`}>
      <input type="checkbox" checked={checked} onChange={onChange} disabled={count === 0 && !checked} />
      {swatch !== undefined && <span className="sf-swatch" style={{ background: swatch }} aria-hidden="true" />}
      <span className="sf-check-label">{label}</span>
      <span className="sf-count">{count}</span>
    </label>
  );
}

/** One option (Size, Colour…): short values as a grid of buttons, longer ones as a checkbox list. */
function FacetFilter({ facet, chosen, count, onToggle, t }: { facet: Facet; chosen: string[]; count: (v: string) => number; onToggle: (v: string) => void; t: ShopText }) {
  const [all, setAll] = useState(false);
  const short = facet.values.every((v) => v.length <= 4);
  const shown = short || all ? facet.values : facet.values.slice(0, SHOW_VALUES);
  const extra = facet.values.length - SHOW_VALUES;

  return (
    <Section title={facet.name}>
      {short ? (
        <div className="sf-sizes">
          {shown.map((v) => {
            const n = count(v);
            const on = chosen.includes(v);
            return (
              <button key={v} type="button" className={`sf-size ${on ? "on" : ""}`} aria-pressed={on} disabled={n === 0 && !on} onClick={() => onToggle(v)} title={`${v} (${n})`}>
                {v}
              </button>
            );
          })}
        </div>
      ) : (
        <>
          {shown.map((v) => (
            <Check key={v} label={v} checked={chosen.includes(v)} count={count(v)} onChange={() => onToggle(v)} swatch={isColour(facet.name) ? v.toLowerCase().replace(/\s+/g, "") : undefined} />
          ))}
          {extra > 0 && (
            <button type="button" className="sf-more" onClick={() => setAll((a) => !a)}>
              {all ? t.sf_less : fill(t.sf_more, extra)}
            </button>
          )}
        </>
      )}
    </Section>
  );
}

/** Two-handle price slider with Min / Max boxes. */
function PriceFilter({
  bounds,
  value,
  onChange,
  t,
}: {
  bounds: { lo: number; hi: number; step: number };
  value: [number, number] | null;
  onChange: (v: [number, number] | null) => void;
  t: ShopText;
}) {
  const [lo, hi] = value ?? [bounds.lo, bounds.hi];
  // The handles move freely while dragging; the filter applies when they are let go.
  const [draft, setDraft] = useState<[number, number]>([lo, hi]);
  const [boxes, setBoxes] = useState<[string, string]>([String(lo), String(hi)]);
  useEffect(() => {
    // follow outside changes (chip removed, "clear all")
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft([lo, hi]);
    setBoxes([String(lo), String(hi)]);
  }, [lo, hi]);

  const commit = (a: number, b: number) => {
    const x = Math.max(bounds.lo, Math.min(a, b));
    const y = Math.min(bounds.hi, Math.max(a, b));
    onChange(x === bounds.lo && y === bounds.hi ? null : [x, y]);
    setDraft([x, y]);
    setBoxes([String(x), String(y)]);
  };
  const pct = (v: number) => ((v - bounds.lo) / (bounds.hi - bounds.lo)) * 100;
  const gap = bounds.step;

  return (
    <Section title={t.sf_price}>
      <div className="sf-range" style={{ "--a": `${pct(draft[0])}%`, "--b": `${pct(draft[1])}%` } as React.CSSProperties}>
        <div className="sf-track" />
        <input
          type="range"
          min={bounds.lo}
          max={bounds.hi}
          step={bounds.step}
          value={draft[0]}
          aria-label={t.sf_min}
          aria-valuetext={formatInr(draft[0])}
          onChange={(e) => {
            const v = Math.min(Number(e.target.value), draft[1] - gap);
            setDraft([v, draft[1]]);
            setBoxes([String(v), boxes[1]]);
          }}
          onPointerUp={() => commit(draft[0], draft[1])}
          onKeyUp={() => commit(draft[0], draft[1])}
        />
        <input
          type="range"
          min={bounds.lo}
          max={bounds.hi}
          step={bounds.step}
          value={draft[1]}
          aria-label={t.sf_max}
          aria-valuetext={formatInr(draft[1])}
          onChange={(e) => {
            const v = Math.max(Number(e.target.value), draft[0] + gap);
            setDraft([draft[0], v]);
            setBoxes([boxes[0], String(v)]);
          }}
          onPointerUp={() => commit(draft[0], draft[1])}
          onKeyUp={() => commit(draft[0], draft[1])}
        />
      </div>
      <div className="sf-price-boxes">
        {([0, 1] as const).map((i) => (
          <label key={i}>
            <span>{i === 0 ? t.sf_min : t.sf_max}</span>
            <span className="sf-price-box">
              ₹
              <input
                type="number"
                inputMode="numeric"
                min={bounds.lo}
                max={bounds.hi}
                value={boxes[i]}
                onChange={(e) => setBoxes(i === 0 ? [e.target.value, boxes[1]] : [boxes[0], e.target.value])}
                onBlur={() => commit(Number(boxes[0]) || bounds.lo, Number(boxes[1]) || bounds.hi)}
                onKeyDown={(e) => e.key === "Enter" && commit(Number(boxes[0]) || bounds.lo, Number(boxes[1]) || bounds.hi)}
              />
            </span>
          </label>
        ))}
      </div>
    </Section>
  );
}

function FilterIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  );
}
