import Link from "next/link";
import type { CSSProperties } from "react";
import { formatInr } from "@/modules/catalog/pricing";
import type { ProductCard as Card } from "@/modules/storefront/catalog";

export type CardLabels = { from: string; get_quote: string; choose_options: string; unavailable: string; sold_out: string; pct_off?: string };

/** Grid card by default; inside a container with class "is-list" it becomes a list row (see .pcard in store.css). */
export function ProductCard({ p, t, style, hidden }: { p: Card; t: CardLabels; style?: CSSProperties; hidden?: boolean }) {
  return (
    <Link href={`/p/${p.slug}`} className="pcard" style={{ ...style, ...(hidden && { display: "none" }) }}>
      <div className="pcard-img" style={p.image ? { backgroundImage: `url("${p.image}")` } : undefined} role="img" aria-label={p.label}>
        {!p.available ? (
          <span className="tag off">{t.unavailable}</span>
        ) : p.soldOut ? (
          <span className="tag off">{t.sold_out}</span>
        ) : t.pct_off && p.discount > 0 ? (
          <span className="tag sale">{t.pct_off.replace(":n", String(p.discount))}</span>
        ) : null}
      </div>
      <div className="pcard-body">
        <span className="pcard-cat">{p.category}</span>
        <h3>{p.label}</h3>
        {p.altLabel && <span className="ta-alt">{p.altLabel}</span>}
        <p className="pcard-desc">{p.description}</p>
        <div className="pcard-foot">
          <div className="pcard-price">
            {p.fromPrice !== null ? (
              <>
                {p.hasRange && <small>{t.from}</small>} {formatInr(p.fromPrice)}
                {t.pct_off && p.mrp !== null && <s className="pcard-mrp">{formatInr(p.mrp)}</s>}
              </>
            ) : (
              <span className="quote-pill">{t.get_quote}</span>
            )}
          </div>
          <span className="pcard-cta">{p.isQuote ? t.get_quote : t.choose_options} →</span>
        </div>
      </div>
    </Link>
  );
}
