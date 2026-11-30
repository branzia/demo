import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { unsubscribeNewsletter } from "@/modules/newsletter/actions";
import { readNewsletterUnsubscribeToken } from "@/modules/newsletter/unsubscribe-token";
import { getTranslator } from "@/modules/storefront/i18n";
import { storeTw } from "@/components/store/tw";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Newsletter preferences", robots: { index: false, follow: false } };

export default async function NewsletterUnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  const [{ token }, query, t] = await Promise.all([params, searchParams, getTranslator()]);
  const payload = readNewsletterUnsubscribeToken(token);
  const subscriber = payload
    ? await db.newsletterSubscriber.findUnique({ where: { id: payload.id }, select: { email: true, status: true } })
    : null;
  return (
    <section className={storeTw("newsletter-unsubscribe")}>
      <p className={storeTw("footer-newsletter-eyebrow")}>{t("newsletter_eyebrow")}</p>
      <h1>{t("newsletter_unsubscribe_title")}</h1>
      {!payload || !subscriber || subscriber.email !== payload.email ? (
        <p>{t("newsletter_invalid_link")}</p>
      ) : subscriber.status === "UNSUBSCRIBED" ? (
        <p>{one(query.done) === "1" ? t("newsletter_unsubscribed") : t("newsletter_already_unsubscribed")}</p>
      ) : (
        <>
          <p>{t("newsletter_unsubscribe_copy")}</p>
          <form action={unsubscribeNewsletter.bind(null, token)}>
            <input type="hidden" name="confirm" value="yes" />
            <button type="submit">{t("newsletter_unsubscribe_button")}</button>
          </form>
        </>
      )}
      <Link href="/" className={storeTw("newsletter-unsubscribe-home")}>{t("go_home")}</Link>
    </section>
  );
}

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}
