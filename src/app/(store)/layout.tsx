import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/modules/settings/service";
import { currentCustomer } from "@/lib/auth/session";
import { cartCount } from "@/modules/cart/service";
import { activeCategories, megaMenu } from "@/modules/storefront/catalog";
import { getLocale, getTranslator, pick } from "@/modules/storefront/i18n";
import { POLICY_KINDS, pairs, telLink, waNumber } from "@/modules/storefront/content";
import { SITE_CONTENT as site } from "@/modules/storefront/site-content";
import { BrandStyle } from "@/components/brand-style";
import { StoreHeader } from "@/components/store/store-header";
import { StoreStylePreview } from "@/components/store/store-style-preview";
import { showStylePreview } from "@/lib/demo";
import { WaChat } from "@/components/store/wa-chat";
import { FacebookIcon, InstagramIcon, LinkedInIcon, YouTubeIcon } from "@/components/store/icons";
import { storeTw } from "@/components/store/tw";

const appUrl = () => process.env.APP_URL?.replace(/\/+$/, "") || "http://localhost:3000";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(appUrl()),
    title: { default: `${s.store_name}${s.tagline ? ` | ${s.tagline}` : ""}`, template: `%s | ${s.store_name}` },
    description: s.tagline || site.hero_lead,
    openGraph: { siteName: s.store_name, type: "website", images: site.hero_image ? [site.hero_image] : undefined },
    icons: s.favicon ? { icon: s.favicon } : undefined,
    alternates: { canonical: "./" },
  };
}

/** Storefront logo: a brand-colour bag tile beside the shop name in lowercase, last word in the brand colour. */
function StoreBrand({ name, light }: { name: string; light?: boolean }) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : null;
  return (
    <span className={storeTw(light ? "brand light brand-in" : "brand-in")} aria-label={name}>
      <span className={storeTw("brand-mark")} aria-hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" />
          <path d="M9 10V7a3 3 0 0 1 6 0v3" />
        </svg>
      </span>
      <span className={storeTw("brand-name")} aria-hidden>
        {words.join(" ")}
        {last && <span className={storeTw("brand-dot")}>{last}</span>}
      </span>
    </span>
  );
}

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const [s, t, loc, customer, count, categories, menu] = await Promise.all([
    getSettings(),
    getTranslator(),
    getLocale(),
    currentCustomer(),
    cartCount(),
    activeCategories(),
    megaMenu(),
  ]);

  const links = [
    { href: "/", label: t("nav_home") },
    { href: "/shop", label: t("nav_shop") },
    ...(s.feature_quotes ? [{ href: "/quote", label: t("nav_quote") }] : []),
    { href: "/about", label: t("nav_about") },
    { href: "/contact", label: t("nav_contact") },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: s.store_name,
    description: s.tagline || undefined,
    telephone: s.mobile || undefined,
    email: s.email || undefined,
    url: appUrl(),
    image: s.logo || site.hero_image || undefined,
    address: s.address ? { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "IN" } : undefined,
    foundingDate: s.since ? String(s.since) : undefined,
    sameAs: [s.instagram_url, s.facebook_url, s.linkedin_url, s.youtube_url].filter(Boolean),
  };

  const social = [
    (s.instagram_url || "https://www.instagram.com/branzia.app/") && { href: s.instagram_url || "https://www.instagram.com/branzia.app/", cls: "s-ig", label: "Instagram", icon: <InstagramIcon /> },
    (s.facebook_url || "https://www.facebook.com/branzia.officials") && { href: s.facebook_url || "https://www.facebook.com/branzia.officials", cls: "s-fb", label: "Facebook", icon: <FacebookIcon /> },
    (s.linkedin_url || "https://www.linkedin.com/company/branzia/") && { href: s.linkedin_url || "https://www.linkedin.com/company/branzia/", cls: "s-li", label: "LinkedIn", icon: <LinkedInIcon /> },
    s.youtube_url && { href: s.youtube_url, cls: "s-yt", label: "YouTube", icon: <YouTubeIcon /> },
  ].filter(Boolean) as { href: string; cls: string; label: string; icon: React.ReactNode }[];

  return (
    <div className={storeTw(loc.alt ? "store alt-lang" : "store")} lang={loc.locale}>
      <BrandStyle settings={s} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <div className={storeTw("topbar")}>
        <div className={storeTw("wrap")}>
          <span>{site.topbar_text}</span>
          {s.mobile && <a href={telLink(s.mobile)}>📞 {s.mobile}</a>}
        </div>
      </div>

      <StoreHeader
        brand={<StoreBrand name={s.store_name} />}
        links={links}
        lang={loc.enabled ? (loc.alt ? { href: "/lang/en", label: "English", code: "en" } : { href: `/lang/${loc.code}`, label: loc.label, code: loc.code }) : null}
        account={{ href: customer ? "/account" : "/login", label: customer ? customer.name.split(" ")[0] : t("login"), aria: t("my_account") }}
        cart={{ count, aria: t("cart") }}
        menuLabel={t("menu")}
        stylePreview={showStylePreview() ? <StoreStylePreview initialFont={s.store_font} /> : undefined}
        mega={{ categories: menu, t: pick(t, ["mm_categories", "mm_count", "mm_view_cat", "mm_shop_all", "mm_empty", "mm_promo", "from", "get_quote"]) }}
      />

      <main id="main" className={storeTw("flex-1")}>
        {children}
      </main>

      <footer className={storeTw("footer")}>
        <div className={storeTw("wrap foot-grid")}>
          <div>
            <StoreBrand name={s.store_name} light />
            {site.footer_text && <p>{site.footer_text}</p>}
            {s.gstin && <p className={storeTw("small")}>GSTIN {s.gstin}</p>}
            {social.length > 0 && (
              <>
                <p className={storeTw("small footer-social-label")}>Find us online</p>
                <div className={storeTw("social on-dark")}>
                {social.map((x) => (
                  <a key={x.cls} href={x.href} target="_blank" rel="noopener" className={storeTw(x.cls)} aria-label={x.label} title={x.label}>
                    {x.icon}
                  </a>
                ))}
                </div>
              </>
            )}
          </div>
          <div>
            <h4>{t("foot_shop")}</h4>
            <ul>
              {categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/shop/${c.slug}`}>{c.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>{t("foot_help")}</h4>
            <ul>
              {s.feature_quotes && (
                <li>
                  <Link href="/quote">{t("foot_quote")}</Link>
                </li>
              )}
              {POLICY_KINDS.map((k) => (
                <li key={k}>
                  <Link href={`/policy/${k}`}>{t(`policy_${k}`)}</Link>
                </li>
              ))}
              <li>
                <Link href="/account">{t("my_account")}</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>{t("foot_visit")}</h4>
            {s.address && <p className={storeTw("small whitespace-pre-line")}>{s.address}</p>}
            <p className={storeTw("small")}>
              {[s.mobile, s.office_phone].filter(Boolean).map((p) => (
                <span key={p}>
                  <a href={telLink(p)}>{p}</a>
                  <br />
                </span>
              ))}
              {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
            </p>
            {s.shop_hours && <p className={storeTw("small")}>{s.shop_hours}</p>}
          </div>
        </div>
        <div className={storeTw("wrap copy")}>
          <span>
            © {new Date().getFullYear()} {s.store_name}. {t("copy_rights")}
          </span>
          <span>
            {t("copy_credit")}{" "}
            <a href="https://branzia.app" target="_blank" rel="noopener">
              Branzia
            </a>
          </span>
        </div>
      </footer>

      {waNumber(s) && (
        <WaChat
          number={waNumber(s)}
          name={s.store_name}
          topics={pairs(site.whatsapp_topics)}
          t={pick(t, ["wa_float", "wa_default", "wa_replies", "wa_bubble", "wa_ph", "wa_msg_aria", "wa_send_aria", "wa_close_aria", "wa_teaser"])}
        />
      )}
    </div>
  );
}
