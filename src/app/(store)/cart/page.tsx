import type { Metadata } from "next";
import Link from "next/link";
import { resolveCart } from "@/modules/cart/service";
import { removeFromCart } from "@/modules/cart/actions";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { formatInr } from "@/modules/catalog/pricing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("your_cart"), robots: { index: false } };
}

export default async function CartPage({ searchParams }: PageProps<"/cart">) {
  const [cart, s, t, sp] = await Promise.all([resolveCart(), getSettings(), getTranslator(), searchParams]);

  const notices = [
    cart.removed.length ? t("cart_removed", { items: [...new Set(cart.removed)].join(", ") }) : null,
    cart.adjusted.length ? t("cart_adjusted", { items: [...new Set(cart.adjusted)].join(", ") }) : null,
    !cart.removed.length && !cart.adjusted.length && sp.changed ? t("cart_changed") : null,
    typeof sp.skipped === "string" && sp.skipped ? t("acc_reorder_skipped", { items: sp.skipped.slice(0, 600) }) : null,
  ].filter(Boolean) as string[];

  const noticeBox = (notices.length > 0 || sp.reordered === "1") && (
    <div className="wrap pt-6">
      {sp.reordered === "1" && (
        <p className="mb-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800" role="status">
          {t("acc_reordered")}
        </p>
      )}
      {notices.map((n) => (
        <p key={n} className="mb-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {n}
        </p>
      ))}
    </div>
  );

  if (!cart.lines.length) {
    return (
      <>
        {noticeBox}
        <section className="wrap py-16 text-center">
          <h1 className="text-4xl! text-secondary-800">{t("cart_empty")}</h1>
          <p className="mt-2 text-muted">{t("cart_empty_p")}</p>
          <Link className="btn btn-primary mt-6" href="/#categories">
            {t("start_shopping")}
          </Link>
        </section>
      </>
    );
  }

  const itemsTotal = cart.subtotal - cart.comboSavings;

  return (
    <>
      {noticeBox}
      <section className="wrap py-8">
        <h1 className="mb-5 text-4xl! text-secondary-800">{t("your_cart")}</h1>
        <div className="grid items-start gap-7 lg:grid-cols-[1fr_340px]">
          <div className="space-y-3">
            {cart.lines.map((l) => (
              <div key={l.key} className="card grid grid-cols-[64px_1fr] items-center gap-4 p-3.5 sm:grid-cols-[90px_1fr_auto]">
                {l.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.image} alt="" className="h-14 w-16 rounded-lg object-cover sm:h-[70px] sm:w-[90px]" />
                ) : (
                  <div className="h-14 w-16 rounded-lg bg-surface sm:h-[70px] sm:w-[90px]" />
                )}
                <div className="min-w-0">
                  <h4 className="text-lg">
                    <Link href={`/p/${l.slug}`} className="hover:underline">
                      {l.name}
                    </Link>
                  </h4>
                  {l.summary && <p className="text-sm text-muted">{l.summary}</p>}
                  <p className="text-sm text-muted">{l.unitPrice === null ? `${t("quantity")}: ${l.qty}` : t("qty_each", { qty: l.qty, unit: formatInr(l.unitPrice) })}</p>
                  {l.notes && (
                    <p className="text-xs text-muted">
                      {t("notes")}: {l.notes}
                    </p>
                  )}
                  {l.files.length > 0 && <p className="text-xs text-green-700">📎 {t("files_n", { n: l.files.length })}</p>}
                  {l.comboDiscount > 0 && <p className="text-xs font-bold text-green-700">{t("combo_saving", { amount: formatInr(l.comboDiscount) })}</p>}
                  {l.designFee > 0 && (
                    <p className="text-xs text-muted">
                      {t("design_fee")}: +{formatInr(l.designFee)}
                    </p>
                  )}
                </div>
                <div className="col-span-2 flex items-center justify-between sm:col-span-1 sm:block sm:text-right">
                  <b>{l.lineTotal === null ? t("quote") : formatInr(l.lineTotal - l.comboDiscount)}</b>
                  <form action={removeFromCart}>
                    <input type="hidden" name="key" value={l.key} />
                    <button className="cursor-pointer text-sm text-secondary underline sm:mt-2">{t("remove")}</button>
                  </form>
                </div>
              </div>
            ))}
          </div>

          <aside className="card p-5 lg:sticky lg:top-24">
            <h3 className="mb-2 text-xl! text-secondary-800">{t("order_summary")}</h3>
            <div className="flex justify-between border-b border-dashed border-line py-1.5">
              <span>{t("subtotal")}</span>
              <b>{formatInr(itemsTotal)}</b>
            </div>
            {cart.designFees > 0 && (
              <div className="flex justify-between border-b border-dashed border-line py-1.5">
                <span>{t("design_fee")}</span>
                <b>{formatInr(cart.designFees)}</b>
              </div>
            )}
            {cart.hasQuote && <p className="mt-2 text-sm text-muted">{t("quote_items_note")}</p>}
            {s.sample_prices && <p className="mt-2 text-xs text-muted">{t("sample_note")}</p>}
            <p className="mt-3 text-sm text-muted">
              {t("cart_perk_coupon")}
              {s.cod_enabled && (
                <>
                  <br />
                  {t("cart_perk_cod")}
                </>
              )}
            </p>
            <Link className="btn btn-primary mt-4 w-full" href="/checkout">
              {t("proceed")}
            </Link>
            <Link className="mt-3 inline-block text-secondary underline" href="/#categories">
              {t("continue_shopping")}
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}
