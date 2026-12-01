import type { Metadata } from "next";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { telLink, waLink } from "@/modules/storefront/content";
import { FacebookIcon, InstagramIcon, WhatsAppIcon, YouTubeIcon } from "@/components/store/icons";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("contact_title"), description: t("contact_intro") };
}

/** Only embed Google Maps URLs, never arbitrary pages. */
function safeMapEmbed(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.pathname.startsWith("/maps") ? u.toString() : null;
  } catch {
    return null;
  }
}

export default async function ContactPage() {
  const [s, t] = await Promise.all([getSettings(), getTranslator()]);
  const map = safeMapEmbed(s.map_embed);

  return (
    <div className="contact-page">
      <section className="contact-hero">
        <div className="wrap contact-hero-inner">
          <div>
            <span className="eyebrow">BRANZIA / CONTACT</span>
            <h1>Let&apos;s make shopping <em>easier.</em></h1>
            <p>{t("contact_intro")}</p>
          </div>
          <div className="contact-hero-index"><b>01</b><span>Real people.<br />Quick answers.</span></div>
        </div>
      </section>

      <section className={`wrap contact-main ${map ? "contact-main-with-map" : ""}`}>
        <div className="contact-details">
          <div className="contact-section-heading"><span className="eyebrow">Start here</span><h2>Choose your<br /><em>quickest route.</em></h2></div>
          <div className="contact-route-grid">
            {s.mobile && <a href={telLink(s.mobile)} className="contact-route contact-route-primary"><span>01 / CALL</span><strong>{s.mobile}</strong><small>Talk to our team directly ↗</small></a>}
            <a href={waLink(s, t("wa_default"))} className="contact-route contact-route-whatsapp" target="_blank" rel="noopener"><span>02 / WHATSAPP</span><strong>Send a message</strong><small>Usually replies quickly ↗</small><WhatsAppIcon size={20} /></a>
            {s.email && <a href={`mailto:${s.email}`} className="contact-route"><span>03 / EMAIL</span><strong>{s.email}</strong><small>For detailed questions ↗</small></a>}
          </div>
          <div className="contact-facts">
            {s.address && <div><span>{t("shop_address")}</span><p className="whitespace-pre-line">{s.address}</p>{s.map_url && <a href={s.map_url} target="_blank" rel="noopener">{t("directions")} ↗</a>}</div>}
            {s.shop_hours && <div><span>{t("hours")}</span><p>{s.shop_hours}</p></div>}
            {s.office_phone && <div><span>{t("office")}</span><p><a href={telLink(s.office_phone)}>{s.office_phone}</a></p></div>}
          </div>
          {(s.instagram_url || s.facebook_url || s.youtube_url) && <div className="contact-social"><span>{t("follow")}</span><p>{t("follow_p")}</p><div>{s.instagram_url && <a href={s.instagram_url} target="_blank" rel="noopener" aria-label="Instagram"><InstagramIcon size={18} /></a>}{s.facebook_url && <a href={s.facebook_url} target="_blank" rel="noopener" aria-label="Facebook"><FacebookIcon size={18} /></a>}{s.youtube_url && <a href={s.youtube_url} target="_blank" rel="noopener" aria-label="YouTube"><YouTubeIcon size={18} /></a>}</div></div>}
        </div>
        {map && <div className="contact-map"><div className="contact-map-label"><span>FIND US</span><b>↘</b></div><iframe loading="lazy" src={map} title={t("map_title")} referrerPolicy="no-referrer-when-downgrade" /></div>}
      </section>
    </div>
  );
}
