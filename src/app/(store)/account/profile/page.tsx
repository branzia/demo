import type { Metadata } from "next";
import { getTranslator } from "@/modules/storefront/i18n";
import { requireCustomer } from "@/modules/customers/session";
import { ProfileForm } from "./profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("acc_nav_profile") };
}

export default async function AccountProfile() {
  const me = await requireCustomer("/account/profile");
  const t = await getTranslator();
  return (
    <>
      <header className="acc-head">
        <div>
          <h1>{t("acc_nav_profile")}</h1>
          <p>{t("acc_profile_lead")}</p>
        </div>
      </header>
      <ProfileForm
        user={{ name: me.name, phone: me.phone ?? "", email: me.email ?? "", company: me.company ?? "", gstin: me.gstin ?? "" }}
        t={{
          name: t("full_name_l"),
          wa: t("acc_wa_number"),
          change_number: t("acc_change_number"),
          email: t("acc_email_login"),
          business: t("acc_business"),
          new_password: t("new_password"),
          confirm_password: t("confirm_password"),
          new_pw_ph: t("acc_new_pw_ph"),
          save: t("acc_save_changes"),
        }}
      />
    </>
  );
}
