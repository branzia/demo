import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/auth/session";
import { getSettings } from "@/modules/settings/service";
import { activeCategories } from "@/modules/storefront/catalog";
import { getTranslator, pick } from "@/modules/storefront/i18n";
import { waLink } from "@/modules/storefront/content";
import { QuoteForm } from "./quote-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("quote_title"), description: t("quote_intro") };
}

export default async function QuotePage({ searchParams }: PageProps<"/quote">) {
  const [s, t, categories, customer, sp] = await Promise.all([getSettings(), getTranslator(), activeCategories(), currentCustomer(), searchParams]);
  if (!s.feature_quotes) notFound();

  const slug = typeof sp.product === "string" ? sp.product : null;
  const product = slug ? await db.product.findUnique({ where: { slug }, select: { id: true, name: true, categoryId: true } }) : null;

  return (
    <>
      <section className="page-head">
        <div className="wrap">
          <h1>{t("quote_title")}</h1>
          <p>{t("quote_intro")}</p>
        </div>
      </section>
      <section className="wrap section narrow">
        <QuoteForm
          t={pick(t, ["name", "wa_number", "email_optional", "email_quote_ph", "need_what", "something_else", "quantity", "qty_ph", "needed_by", "details", "details_ph", "send_quote", "ask_on_wa"])}
          categories={categories.map((c) => ({ id: c.id, label: c.label }))}
          defaults={{
            name: customer?.name,
            phone: customer?.phone ?? undefined,
            email: customer?.email ?? undefined,
            details: product ? t("quote_msg", { name: product.name }) : undefined,
            categoryId: product?.categoryId,
          }}
          product={product ? { id: product.id } : null}
          waHref={waLink(s, t("wa_default"))}
        />
      </section>
    </>
  );
}
