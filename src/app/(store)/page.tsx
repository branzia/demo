import Link from "next/link";
import { getSettings } from "@/modules/settings/service";
import { activeCategories, activeTestimonials, featuredProducts, shopProducts } from "@/modules/storefront/catalog";
import { getTranslator, pick } from "@/modules/storefront/i18n";
import { pairs } from "@/modules/storefront/content";
import { Rich } from "@/components/store/rich-text";
import { SITE_CONTENT as site } from "@/modules/storefront/site-content";
import { ShelfRail } from "@/components/store/shelf-rail";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { formatInr } from "@/modules/catalog/pricing";

export default async function HomePage() {
  const [s, t, categories, featured, testimonials, all] = await Promise.all([getSettings(), getTranslator(), activeCategories(), featuredProducts(8), activeTestimonials(), site.hero_image ? [] : shopProducts()]);
  const cardText = pick(t, ["from", "get_quote", "sold_out"]);
  const benefits = pairs(site.steps).slice(0, 3);
  const heroButton = pairs(site.hero_button)[0];
  const reviews = testimonials.slice(0, 3);
  // no banner photo: show one product from each department, so the hero shows what the store sells
  const heroPicks = all.filter((p, i) => p.image && p.available && all.findIndex((q) => q.image && q.available && q.category === p.category) === i).slice(0, 6);

  return <div className="home">
    <section className="home-hero">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {site.hero_image && <div className="home-hero-media"><img src={site.hero_image} alt="" fetchPriority="high" /></div>}
      {!site.hero_image && heroPicks.length >= 3 && <div className="home-hero-picks">
        {heroPicks.map((p) => <Link key={p.id} href={`/p/${p.slug}`} className="home-hero-pick" style={{ backgroundImage: `url("${p.image}")` }}>
          <span>{p.category}</span>
          <span className="sr-only">{p.label}</span>
        </Link>)}
      </div>}
      <div className="wrap home-hero-inner">
        {site.hero_eyebrow && <span className="home-hero-eyebrow">{site.hero_eyebrow}</span>}
        <h1><Rich text={site.hero_title} /></h1>
        {heroButton && <Link href={heroButton[1] || "#departments"} className="btn home-hero-btn">{heroButton[0]} <b aria-hidden="true">→</b></Link>}
      </div>
    </section>

    {categories.length > 0 && <section className="wrap home-departments" id="departments">
      <div className="home-head"><span className="eyebrow">Pick a lane</span><h2>Browse the <em>departments.</em></h2></div>
      <div className="dept-grid">
        {categories.map((c) => <Link key={c.id} href={`/shop/${c.slug}`} className="dept-tile">
          <h3>{c.label}</h3>
          {c.blurb && <p>{c.blurb}</p>}
          <div className="dept-tile-foot"><span>{t("mm_count", { n: c.count })}</span><i aria-hidden="true">→</i></div>
        </Link>)}
      </div>
    </section>}

    {featured.length > 0 && <section className="home-products home-shelf">
      <ShelfRail head={<div><span className="eyebrow">Fresh from the shelf</span><h2>Things worth <em>taking home.</em></h2></div>}>
        {featured.map((p) => <Link key={p.id} href={`/p/${p.slug}`} className="shelf-card">
          <div className="shelf-card-img" style={p.image ? { backgroundImage: `url("${p.image}")` } : undefined} role="img" aria-label={p.label}>
            {p.soldOut && <span className="shelf-card-tag">{cardText.sold_out}</span>}
          </div>
          <div className="shelf-card-body">
            <small>{p.category}</small>
            <h3>{p.label}</h3>
            <div className="shelf-card-foot">
              <b>{p.fromPrice !== null ? <>{p.hasRange && <span>{cardText.from} </span>}{formatInr(p.fromPrice)}{p.mrp !== null && p.mrp > p.fromPrice && <s>{formatInr(p.mrp)}</s>}</> : cardText.get_quote}</b>
              <i aria-hidden="true">→</i>
            </div>
          </div>
        </Link>)}
      </ShelfRail>
    </section>}

    {reviews.length > 0 && <section className="wrap home-reviews">
      <div className="home-head"><span className="eyebrow">{t("about_voices")}</span><h2>{t("reviews_title")}</h2></div>
      <div className="review-grid">
        {reviews.map((r) => <figure key={r.id} className="review-card">
          <div className="review-stars" aria-label={`${r.rating} / 5`}>{"★".repeat(r.rating)}<span>{"★".repeat(Math.max(0, 5 - r.rating))}</span></div>
          <blockquote>“{r.message}”</blockquote>
          <figcaption>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.photo ? <img src={r.photo} alt="" loading="lazy" /> : <span className="review-initial" aria-hidden="true">{r.name.trim()[0]?.toUpperCase()}</span>}
            <span><b>{r.name}</b>{r.location && <small>{r.location}</small>}</span>
          </figcaption>
        </figure>)}
      </div>
    </section>}

    {benefits.length > 0 && <section className="home-promise">
      <div className="wrap">
        <div className="home-promise-head"><span className="eyebrow">Our promise</span><h2>Less noise. <em>More good.</em></h2></div>
        <div className="home-promise-list">{benefits.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}</div>
      </div>
    </section>}

    <section className="home-newsletter"><div className="wrap home-newsletter-inner"><div className="home-newsletter-mark"><span>{s.store_name} / Letter</span><b>✦</b><small>Useful things.<br />Good stories.</small></div><div className="home-newsletter-copy"><span className="eyebrow">The good stuff, occasionally</span><h2>A little more <em>good</em> in your inbox.</h2><p>New finds, quiet offers and practical ideas for everyday living. No noise. Just the things worth knowing about.</p></div><div className="home-newsletter-card"><div className="home-newsletter-card-head"><span>Join the private list</span><b>Free, always</b></div><NewsletterForm copy={pick(t, ["newsletter_email", "newsletter_submit", "newsletter_pending", "newsletter_consent", "newsletter_privacy"])} /></div></div></section>
  </div>;
}
