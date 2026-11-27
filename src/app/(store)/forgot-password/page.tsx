import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { waLink, waNumber } from "@/modules/storefront/content";
import { ForgotForm } from "../login/auth-forms";
import { AUTH_CARD, authText } from "../login/auth-text";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("forgot_title"), robots: { index: false } };
}

export default async function ForgotPasswordPage() {
  const [t, s] = await Promise.all([getTranslator(), getSettings()]);
  return (
    <section className="wrap py-12">
      <div className={AUTH_CARD}>
        <span className="eyebrow">{t("my_account")}</span>
        <h1 className="text-3xl! text-secondary-800">{t("forgot_title")}</h1>
        <p className="mt-1 text-muted">{t("forgot_lead")}</p>
        <ForgotForm t={authText(t)} />
        <div className="mt-5 space-y-2 text-center text-sm">
          <p>
            <Link href="/login" className="font-semibold text-secondary underline">
              {t("back_to_login")}
            </Link>
          </p>
          {waNumber(s) && (
            <p>
              <a href={waLink(s, t("forgot_msg"))} target="_blank" rel="noopener" className="text-muted underline">
                {t("forgot_wa")}
              </a>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
