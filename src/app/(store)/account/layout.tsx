import type { Metadata } from "next";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/auth/session";
import { getTranslator } from "@/modules/storefront/i18n";
import { customerLogout } from "@/modules/customers/auth-actions";
import { initials } from "@/modules/customers/orders";
import { AccountNav } from "./account-nav";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: { default: t("my_account"), template: `%s · ${t("my_account")}` }, robots: { index: false } };
}

/** Sidebar + content frame for every /account page. Each page checks the sign-in itself (and redirects with ?next=). */
export default async function AccountLayout({ children }: LayoutProps<"/account">) {
  const me = await currentCustomer();
  if (!me) return children;

  const [t, toApprove] = await Promise.all([getTranslator(), db.order.count({ where: { customerId: me.id, status: "proof_sent", proofs: { some: { status: "pending" } } } })]);

  return (
    <section className="wrap acc">
      <aside className="acc-side">
        <div className="acc-user">
          <span className="avatar">{initials(me.name)}</span>
          <div style={{ minWidth: 0 }}>
            <b>{me.name}</b>
            <small>{me.phone ? `+91 ${me.phone}` : me.email}</small>
          </div>
        </div>
        <AccountNav
          label={t("my_account")}
          logout={customerLogout}
          logoutLabel={t("logout")}
          items={[
            { href: "/account", label: t("acc_nav_dashboard") },
            { href: "/account/orders", label: t("acc_nav_orders"), badge: toApprove },
            { href: "/account/addresses", label: t("acc_nav_addresses") },
            { href: "/account/offers", label: t("acc_nav_offers") },
            { href: "/account/profile", label: t("acc_nav_profile") },
          ]}
        />
      </aside>
      <div className="acc-main">{children}</div>
    </section>
  );
}
