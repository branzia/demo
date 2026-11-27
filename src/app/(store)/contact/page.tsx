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
  const card = "card p-5";
  const h4 = "text-xl! text-secondary-800";

  return (
    <>
      <section className="border-b border-line bg-[linear-gradient(135deg,#fff8ec,#f3e3cb)] py-8">
        <div className="wrap">
          <h1 className="text-4xl! text-secondary-800">{t("contact_title")}</h1>
          <p className="mt-1 text-muted">{t("contact_intro")}</p>
        </div>
      </section>

      <section className={`wrap grid gap-7 py-10 ${map ? "lg:grid-cols-[1fr_1.2fr]" : "lg:grid-cols-2"}`}>
        <div className="grid content-start gap-3.5">
          {s.address && (
            <div className={card}>
              <h4 className={h4}>{t("shop_address")}</h4>
              <p className="mt-1 whitespace-pre-line">{s.address}</p>
              {s.map_url && (
                <a href={s.map_url} target="_blank" rel="noopener" className="font-bold text-secondary">
                  {t("directions")}
                </a>
              )}
            </div>
          )}
          <div className={card}>
            <h4 className={h4}>{t("call_wa")}</h4>
            <p className="mt-1">
              {s.mobile && (
                <a href={telLink(s.mobile)} className="font-bold">
                  {s.mobile}
                </a>
              )}
              {s.owner_name && s.mobile && ` (${s.owner_name.split(",")[0]})`}
              {s.office_phone && (
                <>
                  <br />
                  {t("office")}: <a href={telLink(s.office_phone)}>{s.office_phone}</a>
                </>
              )}
            </p>
            <a href={waLink(s, t("wa_default"))} className="btn btn-wa btn-sm mt-3" target="_blank" rel="noopener">
              <WhatsAppIcon size={16} /> WhatsApp
            </a>
          </div>
          {s.email && (
            <div className={card}>
              <h4 className={h4}>{t("email")}</h4>
              <p className="mt-1">
                <a href={`mailto:${s.email}`}>{s.email}</a>
              </p>
            </div>
          )}
          {s.shop_hours && (
            <div className={card}>
              <h4 className={h4}>{t("hours")}</h4>
              <p className="mt-1">{s.shop_hours}</p>
            </div>
          )}
          {(s.instagram_url || s.facebook_url || s.youtube_url) && (
            <div className={card}>
              <h4 className={h4}>{t("follow")}</h4>
              <p className="mt-1 text-sm text-muted">{t("follow_p")}</p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {s.instagram_url && (
                  <a href={s.instagram_url} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-full bg-[radial-gradient(circle_at_30%_107%,#fdf497_0%,#fd5949_45%,#d6249f_60%,#285aeb_90%)] px-4 py-2 font-bold text-white">
                    <InstagramIcon size={18} /> Instagram
                  </a>
                )}
                {s.facebook_url && (
                  <a href={s.facebook_url} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-full bg-[#1877f2] px-4 py-2 font-bold text-white">
                    <FacebookIcon size={18} /> Facebook
                  </a>
                )}
                {s.youtube_url && (
                  <a href={s.youtube_url} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-full bg-[#ff0000] px-4 py-2 font-bold text-white">
                    <YouTubeIcon size={18} /> YouTube
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
        {map && (
          <div className="min-h-[380px] overflow-hidden rounded-2xl border border-line">
            <iframe loading="lazy" src={map} title={t("map_title")} className="h-full min-h-[380px] w-full border-0" referrerPolicy="no-referrer-when-downgrade" />
          </div>
        )}
      </section>
    </>
  );
}
