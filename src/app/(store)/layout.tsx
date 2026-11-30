import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/modules/settings/service";
import { currentCustomer } from "@/lib/auth/session";
import { cartCount } from "@/modules/cart/service";
import { activeCategories, megaMenu } from "@/modules/storefront/catalog";
import { getLocale, getTranslator, pick } from "@/modules/storefront/i18n";
import { POLICY_KINDS, pairs, telLink, waNumber } from "@/modules/storefront/content";
import { BrandStyle } from "@/components/brand-style";
import { StoreHeader } from "@/components/store/store-header";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { WaChat } from "@/components/store/wa-chat";
import { FacebookIcon, InstagramIcon, YouTubeIcon } from "@/components/store/icons";
import { storeTw } from "@/components/store/tw";

const appUrl = () => process.env.APP_URL?.replace(/\/+$/, "") || "http://localhost:3000";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(appUrl()),
    title: { default: `${s.store_name}${s.tagline ? ` | ${s.tagline}` : ""}`, template: `%s | ${s.store_name}` },
    description: s.tagline || s.hero_lead,
    openGraph: { siteName: s.store_name, type: "website", images: s.hero_image ? [s.hero_image] : undefined },
    icons: s.favicon ? { icon: s.favicon } : undefined,
    alternates: { canonical: "./" },
  };
}

function StoreBrand({ name, logo, sub, light }: { name: string; logo: string | null; sub?: string; light?: boolean }) {
  if (logo && !light) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt={name} />;
  }
  return (
    <span className={storeTw(light ? "brand light" : undefined)}>
      <span className={storeTw("brand-name")}>{name}</span>
      {sub && <span className={storeTw("brand-sub")}>{sub}</span>}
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
    image: s.logo || s.hero_image || undefined,
    address: s.address ? { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "IN" } : undefined,
    foundingDate: s.since ? String(s.since) : undefined,
    sameAs: [s.instagram_url, s.facebook_url, s.youtube_url].filter(Boolean),
  };

  const social = [
    s.instagram_url && { href: s.instagram_url, cls: "s-ig", label: "Instagram", icon: <InstagramIcon /> },
    s.facebook_url && { href: s.facebook_url, cls: "s-fb", label: "Facebook", icon: <FacebookIcon /> },
    s.youtube_url && { href: s.youtube_url, cls: "s-yt", label: "YouTube", icon: <YouTubeIcon /> },
  ].filter(Boolean) as { href: string; cls: string; label: string; icon: React.ReactNode }[];

  return (
    <div className={storeTw(loc.alt ? "store alt-lang" : "store")} lang={loc.locale}>
      <BrandStyle settings={s} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <div className={storeTw("topbar")}>
        <div className={storeTw("wrap")}>
          <span>{s.topbar_text}</span>
          {s.mobile && <a href={telLink(s.mobile)}>📞 {s.mobile}</a>}
        </div>
      </div>

      <StoreHeader
        brand={<StoreBrand name={s.store_name} logo={s.logo} sub={s.tagline} />}
        links={links}
        lang={loc.enabled ? (loc.alt ? { href: "/lang/en", label: "English", code: "en" } : { href: `/lang/${loc.code}`, label: loc.label, code: loc.code }) : null}
        account={{ href: customer ? "/account" : "/login", label: customer ? customer.name.split(" ")[0] : t("login"), aria: t("my_account") }}
        cart={{ count, aria: t("cart") }}
        menuLabel={t("menu")}
        mega={{ categories: menu, t: pick(t, ["mm_categories", "mm_count", "mm_view_cat", "mm_shop_all", "mm_empty", "mm_promo", "from", "get_quote"]) }}
      />

      <main id="main" className={storeTw("flex-1")}>
        {children}
      </main>

      <footer className={storeTw("footer")}>
        <div className={storeTw("wrap footer-newsletter")}>
          <div className={storeTw("footer-newsletter-copy")}>
            <p className={storeTw("footer-newsletter-eyebrow")}>{t("newsletter_eyebrow")}</p>
            <h2>{t("newsletter_title")}</h2>
            <p>{t("newsletter_description")}</p>
          </div>
          <NewsletterForm
            copy={pick(t, [
              "newsletter_email",
              "newsletter_submit",
              "newsletter_pending",
              "newsletter_consent",
              "newsletter_privacy",
            ])}
          />
        </div>
        <div className={storeTw("wrap foot-grid")}>
          <div>
            <StoreBrand name={s.store_name} logo={null} light />
            {s.footer_text && <p>{s.footer_text}</p>}
            {s.gstin && <p className={storeTw("small")}>GSTIN {s.gstin}</p>}
            {social.length > 0 && (
              <div className={storeTw("social on-dark")}>
                {social.map((x) => (
                  <a key={x.cls} href={x.href} target="_blank" rel="noopener" className={storeTw(x.cls)} aria-label={x.label} title={x.label}>
                    {x.icon}
                  </a>
                ))}
              </div>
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
          topics={pairs(s.whatsapp_topics)}
          t={pick(t, ["wa_float", "wa_default", "wa_replies", "wa_bubble", "wa_ph", "wa_msg_aria", "wa_send_aria", "wa_close_aria", "wa_teaser"])}
        />
      )}
    </div>
  );
}
