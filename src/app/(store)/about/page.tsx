import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { getSettings } from "@/modules/settings/service";
import { activeTestimonials } from "@/modules/storefront/catalog";
import { getTranslator } from "@/modules/storefront/i18n";
import { lines, pairs, paragraphs, telLink, waLink, youtubeIds } from "@/modules/storefront/content";
import { Rich, RichParagraphs } from "@/components/store/rich-text";
import { WhatsAppIcon } from "@/components/store/icons";
import { YouTubeLite } from "./youtube-lite";

export async function generateMetadata(): Promise<Metadata> {
  const [t, s] = await Promise.all([getTranslator(), getSettings()]);
  return { title: t("about_title"), description: paragraphs(s.story_text)[0]?.slice(0, 155) };
}

/** "✔ text" or "- text" → "text" (services may be typed with their own bullets). */
const stripBullet = (x: string) => x.replace(/^[✔✓•\-*]\s*/, "");

export default async function AboutPage() {
  const [s, t, testimonials] = await Promise.all([getSettings(), getTranslator(), activeTestimonials()]);
  const story = paragraphs(s.story_text);
  const services = lines(s.services).map(stripBullet);
  const promises = pairs(s.steps).slice(0, 4);
  const videos = youtubeIds(s.youtube_ids);
  const title = s.story_title || s.store_name;

  const years = s.since ? new Date().getFullYear() - s.since : 0;
  const stats: [string, string][] = [
    ...(years > 0 ? ([[`${years}+`, t("about_years")]] as [string, string][]) : []),
    ...pairs(s.hero_points),
  ].slice(0, 4);

  const [lead, ...others] = testimonials;
  const initial = (s.store_name.trim()[0] ?? "•").toUpperCase();

  return (
    <div className="ab">
      {/* ── 1. Hero ── */}
      <section className="ab-hero">
        <div className="wrap ab-hero-grid">
          <div className="ab-hero-copy">
            <span className="ab-kicker">
              <i aria-hidden="true" />
              {t("about_title")}
              {s.since ? ` · ${t("about_since", { year: s.since })}` : ""}
            </span>
            <h1>
              <Rich text={title} />
            </h1>
            {s.tagline && <p className="ab-lead">{s.tagline}</p>}
            <div className="ab-cta">
              <Link className="btn btn-primary" href="/shop">
                {t("about_shop")}
              </Link>
              <a className="btn ab-btn-light" href={waLink(s, t("hero_wa_msg"))} target="_blank" rel="noopener">
                <WhatsAppIcon size={18} /> {t("hero_wa")}
              </a>
            </div>
          </div>

          <div className="ab-hero-art">
            {s.about_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.about_image} alt={title} />
            ) : (
              <div className="ab-monogram" aria-hidden="true">
                <span>{initial}</span>
                <small>{s.store_name}</small>
              </div>
            )}
            {s.since && (
              <div className="ab-seal" aria-label={t("about_since", { year: s.since })}>
                <small>{t("about_est")}</small>
                <b>{s.since}</b>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── 2. Numbers ── */}
      {stats.length > 0 && (
        <section className="wrap ab-stats-wrap">
          <dl className="ab-stats" style={{ "--n": stats.length } as CSSProperties}>
            {stats.map(([n, label]) => (
              <div key={n + label}>
                <dt>{label}</dt>
                <dd>{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* ── 3. Story ── */}
      {story.length > 0 && (
        <section className="wrap ab-section ab-story">
          <header className="ab-side">
            <span className="ab-num">01</span>
            <span className="eyebrow">{t("story_eyebrow")}</span>
          </header>
          <div>
            <div className="ab-prose">
              <RichParagraphs paragraphs={story} />
            </div>
            {s.footer_text && (
              <blockquote className="ab-pull">
                <Rich text={s.footer_text} />
              </blockquote>
            )}
            {(s.owner_name || s.gstin) && (
              <div className="ab-sign">
                {s.owner_name && (
                  <div>
                    <b>{s.owner_name}</b>
                    <small>
                      {t("owner")}, {s.store_name}
                    </small>
                  </div>
                )}
                {s.gstin && (
                  <small className="ab-gst">
                    {t("gstin")} · {s.gstin}
                  </small>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── 4. Promise ── */}
      {promises.length > 0 && (
        <section className="ab-band">
          <div className="wrap ab-section">
            <div className="ab-head">
              <span className="ab-num">02</span>
              <h2>{t("about_promise")}</h2>
              <p>{t("about_promise_sub")}</p>
            </div>
            <ol className="ab-promise">
              {promises.map(([h, p], i) => (
                <li key={h + i}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <h3>{h}</h3>
                  {p && <p>{p}</p>}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* ── 5. What we offer ── */}
      {services.length > 0 && (
        <section className="wrap ab-section ab-offer">
          <div className="ab-head">
            <span className="ab-num">{promises.length > 0 ? "03" : "02"}</span>
            <h2>{t("what_we_do")}</h2>
            <p>{t("about_offer_sub")}</p>
          </div>
          <ul className="ab-offer-list">
            {services.map((x) => (
              <li key={x}>
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                  <path d="m5 10.5 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── 6. Voices ── */}
      {lead && (
        <section className="ab-voices">
          <div className="wrap ab-section">
            <span className="eyebrow">{t("about_voices")}</span>
            <figure className="ab-quote">
              <div className="stars" aria-label={`${lead.rating} / 5`}>
                {"★".repeat(lead.rating)}
              </div>
              <blockquote>{lead.message}</blockquote>
              <figcaption>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {lead.photo && <img src={lead.photo} alt="" loading="lazy" />}
                <span>
                  <b>{lead.name}</b>
                  {lead.location && <small>{lead.location}</small>}
                </span>
              </figcaption>
            </figure>
            {others.length > 0 && (
              <div className="ab-quotes">
                {others.slice(0, 3).map((r) => (
                  <figure key={r.id}>
                    <div className="stars" aria-label={`${r.rating} / 5`}>
                      {"★".repeat(r.rating)}
                    </div>
                    <blockquote>“{r.message}”</blockquote>
                    <figcaption>
                      {r.name}
                      {r.location && `, ${r.location}`}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── 7. Videos ── */}
      {videos.length > 0 && (
        <section className="wrap ab-section">
          <div className="ab-head">
            <h2>{t("watch")}</h2>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {videos.map((id) => (
              <YouTubeLite key={id} id={id} title={s.store_name} playLabel={t("play_video")} />
            ))}
          </div>
        </section>
      )}

      {/* ── 8. Visit ── */}
      <section className="wrap ab-section">
        <div className="ab-visit">
          <div>
            <h2>{t("about_cta_title")}</h2>
            <p>{t("about_cta_text")}</p>
            <div className="ab-cta">
              <a className="btn btn-wa" href={waLink(s, t("hero_wa_msg"))} target="_blank" rel="noopener">
                <WhatsAppIcon size={18} /> {t("hero_wa")}
              </a>
              <Link className="btn ab-btn-light" href="/contact">
                {t("about_cta_contact")}
              </Link>
            </div>
          </div>
          <dl className="ab-visit-info">
            {s.address && (
              <div>
                <dt>{t("shop_address")}</dt>
                <dd className="whitespace-pre-line">{s.address}</dd>
                {s.map_url && (
                  <a href={s.map_url} target="_blank" rel="noopener">
                    {t("directions")}
                  </a>
                )}
              </div>
            )}
            {s.shop_hours && (
              <div>
                <dt>{t("about_hours")}</dt>
                <dd>{s.shop_hours}</dd>
              </div>
            )}
            {s.mobile && (
              <div>
                <dt>{t("call_wa")}</dt>
                <dd>
                  <a href={telLink(s.mobile)}>{s.mobile}</a>
                </dd>
              </div>
            )}
          </dl>
        </div>
      </section>
    </div>
  );
}
