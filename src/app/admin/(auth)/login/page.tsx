import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth/session";
import { demoAdmin } from "@/lib/demo";
import { getSettings } from "@/modules/settings/service";
import { BrandStyle } from "@/components/brand-style";
import { Wordmark } from "@/components/wordmark";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  if (await currentAdmin()) redirect("/admin");
  const [{ next }, settings] = await Promise.all([searchParams, getSettings()]);

  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center px-4 py-12"
      style={{ background: "radial-gradient(800px 400px at 50% 0%, color-mix(in oklab, var(--color-primary) 8%, transparent), transparent 70%), var(--color-gray-50)" }}
    >
      <BrandStyle settings={settings} />
      <section className="w-full max-w-lg rounded-xl bg-white px-6 py-12 shadow-sm ring-1 ring-gray-950/5 sm:px-12">
        <div className="mb-4 flex justify-center">
          <Wordmark name={settings.store_name} logo={settings.logo} caption="Admin panel" size="lg" />
        </div>
        <h1 className="mb-8 text-center text-2xl font-bold tracking-tight text-gray-950">Sign in</h1>
        <LoginForm next={typeof next === "string" ? next : undefined} demo={demoAdmin()} />
        <p className="mt-6 text-center text-[13px]">
          <Link href="/" className="font-semibold text-primary-600 hover:underline">&larr; Back to storefront</Link>
        </p>
      </section>
    </main>
  );
}
