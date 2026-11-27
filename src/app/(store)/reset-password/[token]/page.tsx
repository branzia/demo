import type { Metadata } from "next";
import Link from "next/link";
import { getTranslator } from "@/modules/storefront/i18n";
import { ResetForm } from "../../login/auth-forms";
import { AUTH_CARD, authText } from "../../login/auth-text";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("reset_title"), robots: { index: false }, referrer: "no-referrer" };
}

export default async function ResetPasswordPage({ params, searchParams }: PageProps<"/reset-password/[token]">) {
  const [{ token }, sp, t] = await Promise.all([params, searchParams, getTranslator()]);
  return (
    <section className="wrap py-12">
      <div className={AUTH_CARD}>
        <span className="eyebrow">{t("my_account")}</span>
        <h1 className="text-3xl! text-secondary-800">{t("reset_title")}</h1>
        <p className="mt-1 text-muted">{t("reset_lead")}</p>
        <ResetForm t={authText(t)} token={token} email={typeof sp.email === "string" ? sp.email : ""} />
        <p className="mt-5 text-center text-sm">
          <Link href="/forgot-password" className="text-muted underline">
            {t("send_reset_link")}
          </Link>
        </p>
      </div>
    </section>
  );
}
