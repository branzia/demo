import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentCustomer } from "@/lib/auth/session";
import { getTranslator } from "@/modules/storefront/i18n";
import { safeNext } from "@/modules/customers/session";
import { demoCustomer } from "@/lib/demo";
import { LoginForm, RegisterForm } from "./auth-forms";
import { AUTH_CARD, authText } from "./auth-text";

export async function generateMetadata({ searchParams }: PageProps<"/login">): Promise<Metadata> {
  const [t, sp] = await Promise.all([getTranslator(), searchParams]);
  return { title: sp.mode === "register" ? t("register_title") : t("log_in"), robots: { index: false } };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [t, sp, me] = await Promise.all([getTranslator(), searchParams, currentCustomer()]);
  const next = safeNext(sp.next);
  if (me) redirect(next);

  const register = sp.mode === "register";
  const q = (mode?: string) => {
    const p = new URLSearchParams();
    if (mode) p.set("mode", mode);
    if (next !== "/account") p.set("next", next);
    return `/login${p.size ? `?${p}` : ""}`;
  };

  return (
    <section className="wrap py-12">
      <div className={AUTH_CARD}>
        <span className="eyebrow">{t("my_account")}</span>
        {register ? (
          <>
            <h1 className="text-3xl! text-secondary-800">{t("register_title")}</h1>
            <p className="mt-1 text-muted">{t("register_lead")}</p>
            <RegisterForm t={authText(t)} next={next} />
            <p className="mt-5 text-center text-sm text-muted">
              {t("have_account")}{" "}
              <Link href={q()} className="font-semibold text-secondary underline">
                {t("log_in")}
              </Link>
            </p>
          </>
        ) : (
          <>
            <h1 className="text-3xl! text-secondary-800">{t("login_title")}</h1>
            <p className="mt-1 text-muted">{t("login_lead")}</p>
            <LoginForm t={authText(t)} next={next} demo={demoCustomer()} />
            <p className="mt-5 text-center text-sm text-muted">
              {t("no_account")}{" "}
              <Link href={q("register")} className="font-semibold text-secondary underline">
                {t("create_account")}
              </Link>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
