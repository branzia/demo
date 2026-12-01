import type { Translator } from "@/modules/storefront/i18n";
import type { AuthText } from "./auth-forms";

export function authText(t: Translator): AuthText {
  return {
    email: t("email_address"),
    password: t("password"),
    remember: t("remember_me"),
    forgot: t("forgot"),
    log_in: t("log_in"),
    name: t("full_name_l"),
    wa: t("wa_number_l"),
    confirm: t("confirm_password"),
    create: t("create_account"),
    new_password: t("new_password"),
    send_link: t("send_reset_link"),
    save_password: t("save_password"),
    demo_note: t("demo_login_note"),
  };
}

/** The card the auth forms sit in. */
export const AUTH_CARD = "mx-auto max-w-md rounded-3xl border border-line bg-card p-7 shadow-lg shadow-plum-900/5";
