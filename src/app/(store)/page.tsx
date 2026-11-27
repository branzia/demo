import Link from "next/link";
import { getSettings } from "@/modules/settings/service";
import { activeCategories, activeTestimonials, featuredProducts } from "@/modules/storefront/catalog";
import { getTranslator, pick } from "@/modules/storefront/i18n";
import { pairs, paragraphs, waLink } from "@/modules/storefront/content";
import { ProductCard } from "@/components/store/product-card";
import { Rich } from "@/components/store/rich-text";
import { WhatsAppIcon } from "@/components/store/icons";
import { formatInr } from "@/modules/catalog/pricing";

export default async function HomePage() {
  const [s, t, categories, featured, testimonials] = await Promise.all([
    getSettings(),
    getTranslator(),
    activeCategories(),
    featuredProducts(8),
    activeTestimonials(),
  ]);
  const cardText = pick(t, ["from", "get_quote", "choose_options", "unavailable", "sold_out"]);
  const steps = pairs(s.steps).slice(0, 4);
  const story = paragraphs(s.story_text);
  const collage = featured.filter((p) => p.image).slice(0, 4);

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            {s.hero_eyebrow && <span className="eyebrow">{s.hero_eyebrow}</span>}
            <h1>
              <Rich text={s.hero_title || s.store_name} />
            </h1>
            {s.hero_lead && <p className="lead">{s.hero_lead}</p>}
            <div className="hero-cta">
              <Link className="btn btn-primary" href="#categories">
                {t("shop_hero")}
              </Link>
              <a className="btn btn-ghost" href={waLink(s, t("hero_wa_msg"))} data-wa-msg={t("hero_wa_msg")} target="_blank" rel="noopener">
                <WhatsAppIcon size={18} /> {t("hero_wa")}
              </a>
            </div>
            <ul className="hero-points">
              {pairs(s.hero_points).map(([b, rest]) => (
                <li key={b + rest}>
                  <b>{b}</b> {rest}
                </li>
              ))}
            </ul>
          </div>
          {s.hero_image ? (
            <div className="hero-art">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.hero_image} alt={s.store_name} />
            </div>
          ) : (
            // No hero photo set: show four featured products instead
            collage.length === 4 && (
              <div className="hero-collage">
                {collage.map((p) => (
                  <Link key={p.id} href={`/p/${p.slug}`} className="hero-tile">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image!} alt={p.label} />
                    <span>
                      <b>{p.label}</b>
                      {p.fromPrice !== null && <em>{formatInr(p.fromPrice)}</em>}
                    </span>
                  </Link>
                ))}
              </div>
            )
          )}
        </div>
      </section>

      {categories.length > 0 && (
        <section className="wrap section scroll-mt-24" id="categories">
          <div className="sec-head">
            <h2>{t("cats_title")}</h2>
          </div>
          <div className="cgrid">
            {categories.map((c) => (
              <Link key={c.id} href={`/shop/${c.slug}`} className="ccard">
                <div className="ccard-img" style={c.image ? { backgroundImage: `url("${c.image}")` } : undefined} role="img" aria-label={c.label} />
                <div className="ccard-body">
                  <h3>{c.label}</h3>
                  {c.altLabel && <span className="ta-alt">{c.altLabel}</span>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {steps.length > 0 && (
        <section className="band">
          <div className="wrap steps">
            {steps.map(([h, p], i) => (
              <div key={i}>
                <span>{i + 1}</span>
                <h4>{h}</h4>
                <p>{p}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {featured.length > 0 && (
        <section className="wrap section">
          <div className="sec-head">
            <h2>{t("popular")}</h2>
          </div>
          <div className="pgrid">
            {featured.map((p) => (
              <ProductCard key={p.id} p={p} t={cardText} />
            ))}
          </div>
        </section>
      )}

      {story.length > 0 && (
        <section className={s.about_image ? "wrap section about-teaser" : "wrap section about-teaser no-img"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {s.about_image && <img src={s.about_image} alt={s.story_title || s.store_name} loading="lazy" />}
          <div>
            <span className="eyebrow">{t("story_eyebrow")}</span>
            <h2>{s.story_title}</h2>
            <p>
              <Rich text={story[0]} />
            </p>
            <Link className="btn btn-ghost" href="/about">
              {t("read_more")}
            </Link>
          </div>
        </section>
      )}

      {testimonials.length > 0 && (
        <section className="band band-light">
          <div className="wrap section">
            <div className="sec-head">
              <h2>{t("reviews_title")}</h2>
            </div>
            <div className="reviews">
              {testimonials.map((r) => (
                <figure key={r.id}>
                  <div className="stars" aria-label={`${r.rating} / 5`}>
                    {"★".repeat(r.rating)}
                    {"☆".repeat(Math.max(0, 5 - r.rating))}
                  </div>
                  <blockquote>“{r.message}”</blockquote>
                  <figcaption>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.photo && <img src={r.photo} alt={r.name} loading="lazy" />}
                    <span>
                      {r.name}
                      {r.location && `, ${r.location}`}
                      {r.givenOn && ` · ${r.givenOn.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
