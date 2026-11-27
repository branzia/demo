import Link from "next/link";
import { getSettings } from "@/modules/settings/service";
import { shopProducts, type StoreCategory } from "@/modules/storefront/catalog";
import { getTranslator, pick } from "@/modules/storefront/i18n";
import { waLink } from "@/modules/storefront/content";
import { ShopFilter, type ShopParams } from "./shop-filter";

const SHOP_TEXT = [
  "from", "get_quote", "choose_options", "unavailable", "sold_out", "pct_off",
  "search_ph", "search_aria", "sort_by", "sort_aria", "sort_rec", "sort_pop", "sort_asc", "sort_desc", "sort_off", "sort_az", "sort_za",
  "view_aria", "grid_view", "list_view", "count", "no_match", "clear_filters", "or", "ask_us_wa", "no_match_tail",
  "sf_filters", "sf_clear_all", "sf_price", "sf_min", "sf_max", "sf_avail", "sf_in_stock", "sf_on_sale",
  "sf_more", "sf_less", "sf_show", "sf_close", "sf_remove",
] as const;

/** A category page: banner, then filters + products. Categories themselves are picked from the Shop mega menu. */
export async function ShopView({ category, params }: { category: StoreCategory; params: ShopParams }) {
  const [s, t, cards] = await Promise.all([getSettings(), getTranslator(), shopProducts(category.id)]);

  return (
    <>
      <section className="border-b border-line bg-[linear-gradient(135deg,#fff8ec,#f3e3cb)] py-8">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">{t("home")}</Link> / {category.label}
          </nav>
          <h1 className="text-4xl! text-secondary-800">
            {category.label}
            {category.altLabel && <span className="ml-2 align-middle text-base text-primary-800">{category.altLabel}</span>}
          </h1>
          {category.blurb && <p className="mt-1 text-muted">{category.blurb}</p>}
        </div>
      </section>

      <ShopFilter key={category.id} cards={cards} t={pick(t, SHOP_TEXT)} waHref={waLink(s, t("not_listed_msg"))} init={params} />
    </>
  );
}
