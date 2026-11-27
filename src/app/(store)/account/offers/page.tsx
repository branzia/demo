import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getTranslator } from "@/modules/storefront/i18n";
import { liveOfferCoupons } from "@/modules/coupons/service";
import { formatInr } from "@/modules/catalog/pricing";
import { requireCustomer } from "@/modules/customers/session";
import { CouponTicket } from "@/components/store/account-bits";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("acc_nav_offers") };
}

export default async function AccountOffers() {
  const me = await requireCustomer("/account/offers");
  const where = { customerId: me.id, status: { not: "cancelled" as const } };
  const [t, offers, used, saved] = await Promise.all([
    getTranslator(),
    liveOfferCoupons(),
    db.order.findMany({ where: { ...where, couponCode: { not: null } }, distinct: ["couponCode"], select: { couponCode: true } }),
    db.order.aggregate({ where, _sum: { discount: true } }),
  ]);

  const [before, after] = t("acc_offers_lead").split(":amount");
  return (
    <>
      <header className="acc-head">
        <div>
          <h1>{t("acc_nav_offers")}</h1>
          <p>
            {before}
            <b>{formatInr(Number(saved._sum.discount ?? 0))}</b>
            {after}
          </p>
        </div>
      </header>

      {offers.length ? (
        <div className="coupon-grid">
          {offers.map(({ coupon, rules }) => (
            <CouponTicket key={coupon.id} t={t} c={coupon} describe={rules} />
          ))}
        </div>
      ) : (
        <div className="acc-card empty-state">
          <p>{t("acc_no_offers")}</p>
        </div>
      )}

      {used.length > 0 && (
        <div className="acc-card">
          <h3>{t("acc_used_coupons")}</h3>
          <p className="flex flex-wrap gap-2">
            {used.map((u) => (
              <code key={u.couponCode} className="cp-code used">
                {u.couponCode}
              </code>
            ))}
          </p>
        </div>
      )}
    </>
  );
}
