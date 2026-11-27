import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getTranslator } from "@/modules/storefront/i18n";
import { requireCustomer } from "@/modules/customers/session";
import { AddressBook } from "./address-book";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("acc_nav_addresses") };
}

export default async function AccountAddresses() {
  const me = await requireCustomer("/account/addresses");
  const [t, addresses] = await Promise.all([getTranslator(), db.address.findMany({ where: { customerId: me.id }, orderBy: [{ isDefault: "desc" }, { id: "asc" }] })]);

  return (
    <AddressBook
      defaultCity={addresses[0]?.city ?? ""}
      addresses={addresses.map((a) => ({ id: a.id, label: a.label, line: a.line, city: a.city ?? "", pincode: a.pincode, isDefault: a.isDefault }))}
      t={{
        title: t("acc_nav_addresses"),
        lead: t("acc_addr_lead"),
        add: t("acc_add_addr"),
        new: t("acc_new_addr"),
        edit_t: t("acc_edit_addr"),
        label: t("acc_label"),
        pincode: t("pincode").replace(" *", ""),
        line: t("acc_address_line"),
        city: t("acc_city"),
        use_default: t("acc_use_default"),
        save: t("acc_save_addr"),
        cancel: t("acc_cancel"),
        default: t("acc_default"),
        edit: t("acc_edit"),
        set_default: t("acc_set_default"),
        delete: t("acc_delete"),
        none: t("acc_no_addr"),
        pin: t("acc_pin"),
        confirm: t("acc_delete_addr_confirm"),
      }}
    />
  );
}
