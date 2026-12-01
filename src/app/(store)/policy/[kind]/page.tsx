import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { POLICY_KINDS, paragraphs, type PolicyKind } from "@/modules/storefront/content";
import { SITE_CONTENT as site } from "@/modules/storefront/site-content";
import { RichParagraphs } from "@/components/store/rich-text";

const isKind = (k: string): k is PolicyKind => (POLICY_KINDS as readonly string[]).includes(k);

export async function generateMetadata({ params }: PageProps<"/policy/[kind]">): Promise<Metadata> {
  const { kind } = await params;
  if (!isKind(kind)) return {};
  return { title: (await getTranslator())(`policy_${kind}`) };
}

export default async function PolicyPage({ params }: PageProps<"/policy/[kind]">) {
  const { kind } = await params;
  if (!isKind(kind)) notFound();
  const [s, t] = await Promise.all([getSettings(), getTranslator()]);

  return (
    <>
      <section className="border-b border-line bg-[linear-gradient(135deg,#fff8ec,#f3e3cb)] py-8">
        <div className="wrap">
          <h1 className="text-4xl! text-secondary-800">{t(`policy_${kind}`)}</h1>
        </div>
      </section>
      <section className="wrap prose-shop max-w-3xl! py-10">
        <RichParagraphs paragraphs={paragraphs(site[`policy_${kind}`])} />
        {kind === "privacy" && (s.email || s.mobile) && <p>{[s.email, s.mobile].filter(Boolean).join(" · ")}</p>}
      </section>
    </>
  );
}
