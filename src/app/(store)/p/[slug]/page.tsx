import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getSettings } from "@/modules/settings/service";
import { productBySlug } from "@/modules/storefront/catalog";
import { getTranslator, pick } from "@/modules/storefront/i18n";
import { lines, waLink } from "@/modules/storefront/content";
import { SITE_CONTENT as site } from "@/modules/storefront/site-content";
import { ProductCard } from "@/components/store/product-card";
import { ProductBuy } from "./product-buy";

const load = cache(productBySlug);

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return {};
  const description = p.description.replace(/\s+/g, " ").slice(0, 155) || undefined;
  return { title: p.label, description, openGraph: { title: p.label, description, images: p.image ? [p.image] : undefined } };
}

export default async function ProductPage({ params }: PageProps<"/p/[slug]">) {
  const [p, s, t] = await Promise.all([load((await params).slug), getSettings(), getTranslator()]);
  if (!p) notFound();

  const waMsg = p.isQuote ? t("quote_msg", { name: p.englishName }) : t("product_msg", { name: p.englishName });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.englishName,
    description: p.description || undefined,
    image: [p.image, ...p.gallery].filter(Boolean),
    brand: { "@type": "Brand", name: s.store_name },
    offers:
      p.fromPrice !== null
        ? {
            "@type": "Offer",
            priceCurrency: "INR",
            price: p.fromPrice,
            availability: p.available && !p.soldOut ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            url: `${process.env.APP_URL?.replace(/\/+$/, "") ?? ""}/p/${p.slug}`,
          }
        : undefined,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="wrap py-8">
        <nav className="crumbs mb-4!" aria-label="Breadcrumb">
          <Link href="/">{t("home")}</Link> / <Link href={`/shop/${p.category.slug}`}>{p.category.label}</Link> / {p.label}
        </nav>
        <ProductBuy
          key={p.id}
          product={p}
          waHref={waLink(s, waMsg)}
          waMsg={waMsg}
          samplePrices={s.sample_prices}
          designFee={Number(s.design_fee || 0)}
          assurances={lines(site.assurances)}
          t={pick(t, [
            "sample_note", "requirements", "requirements_ph", "add_quote", "ask_on_wa", "quantity", "notes_label", "notes_ph",
            "add_cart", "each", "unavailable", "sold_out", "only_left", "bulk_tier", "choose", "upload_help", "upload_multi",
            "variant_unavailable", "bought_together", "this_item", "add_all", "combo_total", "you_save", "choose_options_link",
            "design_upload", "design_me", "view_cart",
          ])}
        />
      </section>

      {p.related.length > 0 && (
        <section className="wrap py-8">
          <h2 className="mb-5 text-3xl! text-secondary-800">{t("more_in", { cat: p.category.label })}</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
            {p.related.map((r) => (
              <ProductCard key={r.id} p={r} t={pick(t, ["from", "get_quote", "choose_options", "unavailable", "sold_out"])} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
