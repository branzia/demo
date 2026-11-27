import Link from "next/link";
import { getTranslator } from "@/modules/storefront/i18n";

export default async function StoreNotFound() {
  const t = await getTranslator();
  return (
    <section className="wrap section narrow text-center">
      <h1>{t("not_found")}</h1>
      <p className="mt-2 text-muted">{t("not_found_p")}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-primary">
          {t("go_home")}
        </Link>
        <Link href="/#categories" className="btn btn-ghost">
          {t("shop_hero")}
        </Link>
      </div>
    </section>
  );
}
