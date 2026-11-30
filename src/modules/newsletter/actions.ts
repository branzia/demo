"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { getTranslator } from "@/modules/storefront/i18n";
import { readNewsletterUnsubscribeToken } from "./unsubscribe-token";

export type NewsletterFormState = { status: "idle" | "success" | "error"; message: string };

const SignupSchema = z.object({
  email: z.email().max(191),
  consent: z.literal("on"),
});

export async function subscribeNewsletter(_previous: NewsletterFormState, form: FormData): Promise<NewsletterFormState> {
  const t = await getTranslator();
  if (String(form.get("website") ?? "").trim()) return { status: "success", message: t("newsletter_success") };

  const parsed = SignupSchema.safeParse({
    email: String(form.get("email") ?? "").trim(),
    consent: String(form.get("consent") ?? ""),
  });
  if (!parsed.success) return { status: "error", message: t("newsletter_invalid") };

  const email = parsed.data.email.toLowerCase();
  const requestHeaders = await headers();
  const ip = (requestHeaders.get("x-forwarded-for")?.split(",")[0] ?? requestHeaders.get("x-real-ip") ?? "unknown").trim();
  if (!rateLimit(`newsletter-ip:${ip}`, 10, 10 * 60).ok || !rateLimit(`newsletter-email:${email}`, 3, 60 * 60).ok) {
    return { status: "error", message: t("too_many") };
  }

  const now = new Date();
  await db.newsletterSubscriber.upsert({
    where: { email },
    create: { email, status: "SUBSCRIBED", consentAt: now, source: "website_footer" },
    update: { status: "SUBSCRIBED", consentAt: now, unsubscribedAt: null, source: "website_footer" },
  });

  revalidatePath("/admin/newsletter");
  return { status: "success", message: t("newsletter_success") };
}

export async function unsubscribeNewsletter(token: string, _form: FormData): Promise<void> {
  if (_form.get("confirm") !== "yes") redirect("/newsletter/unsubscribe/invalid");
  const payload = readNewsletterUnsubscribeToken(token);
  if (!payload) redirect("/newsletter/unsubscribe/invalid");

  const subscriber = await db.newsletterSubscriber.findUnique({
    where: { id: payload.id },
    select: { email: true, status: true },
  });
  if (!subscriber || subscriber.email !== payload.email) redirect("/newsletter/unsubscribe/invalid");

  if (subscriber.status === "SUBSCRIBED") {
    await db.newsletterSubscriber.update({
      where: { id: payload.id },
      data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() },
    });
  }
  revalidatePath("/admin/newsletter");
  redirect(`/newsletter/unsubscribe/${encodeURIComponent(token)}?done=1`);
}
