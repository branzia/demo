"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { createSession, destroyAllSessions, destroySession } from "@/lib/auth/session";
import { hashPassword, hashToken, newToken, verifyPassword } from "@/lib/auth/tokens";
import { emit } from "@/modules/notifications/events";
import { passwordResetEmail } from "@/modules/notifications/emails";
import { getSettings } from "@/modules/settings/service";
import { getTranslator } from "@/modules/storefront/i18n";
import { findCart } from "@/modules/cart/service";
import { normalizePhone } from "@/modules/coupons/service";
import { isDemoCustomer } from "@/lib/demo";
import { safeNext } from "./session";

export type AuthState = { error?: string; ok?: string; field?: string; values?: Record<string, string>; at?: number };

const RESET_MINUTES = 60;

async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}

const str = (form: FormData, key: string, max = 255) => String(form.get(key) ?? "").trim().slice(0, max);
const isEmail = (v: string) => z.email().safeParse(v).success;

/** Give a guest cart to the customer who just signed in. */
async function claimCart(customerId: number) {
  const cart = await findCart();
  if (cart && !cart.customerId) await db.cart.update({ where: { id: cart.id }, data: { customerId } });
}

export async function customerLogin(_prev: AuthState, form: FormData): Promise<AuthState> {
  const t = await getTranslator();
  const email = str(form, "email", 191).toLowerCase();
  const password = String(form.get("password") ?? "");
  const values = { email };
  const fail = (error: string, field = "email"): AuthState => ({ error, field, values, at: Date.now() });

  if (!isEmail(email) || !password) return fail(t("login_failed"));

  const ip = await clientIp();
  const perIp = rateLimit(`cust-login-ip:${ip}`, 20, 10 * 60);
  const perEmail = rateLimit(`cust-login:${ip}:${email}`, 5, 60);
  if (!perIp.ok || !perEmail.ok) return fail(t("login_throttle", { seconds: Math.max(perIp.ok ? 0 : perIp.retryAfter, perEmail.ok ? 0 : perEmail.retryAfter) }));

  const customer = await db.customer.findUnique({ where: { email } });
  if (!(await verifyPassword(password, customer?.passwordHash)) || !customer) return fail(t("login_failed"));
  if (!customer.isActive) return fail(t("account_disabled"));

  await createSession("CUSTOMER", customer.id, form.get("remember") === "on");
  await claimCart(customer.id);
  revalidatePath("/", "layout");
  redirect(safeNext(form.get("next")));
}

export async function customerRegister(_prev: AuthState, form: FormData): Promise<AuthState> {
  const t = await getTranslator();
  const name = str(form, "name", 120);
  const email = str(form, "email", 191).toLowerCase();
  const phone = normalizePhone(str(form, "phone", 20));
  const password = String(form.get("password") ?? "");
  const values = { name, email, phone };
  const fail = (error: string, field: string): AuthState => ({ error, field, values, at: Date.now() });

  if (!rateLimit(`cust-register:${await clientIp()}`, 10, 10 * 60).ok) return fail(t("too_many"), "email");
  if (name.length < 2) return fail(t("required_name"), "name");
  if (!isEmail(email)) return fail(t("invalid_email"), "email");
  if (phone.length !== 10) return fail(t("required_phone"), "phone");
  if (password.length < 8) return fail(t("password_short"), "password");
  if (password !== String(form.get("password_confirmation") ?? "")) return fail(t("password_mismatch"), "password");

  if (await db.customer.findUnique({ where: { email }, select: { id: true } })) return fail(t("email_taken"), "email");
  // A number already used at checkout belongs to that customer; they can't be taken over from here.
  if (await db.customer.findUnique({ where: { phone }, select: { id: true } })) return fail(t("phone_taken"), "phone");

  const customer = await db.customer.create({ data: { name, email, phone, passwordHash: await hashPassword(password) } });
  await createSession("CUSTOMER", customer.id);
  await claimCart(customer.id);
  await emit({ type: "customer.welcome", customerId: customer.id });
  revalidatePath("/", "layout");
  redirect(safeNext(form.get("next")));
}

/** Always answers the same way, so the form can't be used to find out who has an account. */
export async function requestPasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const t = await getTranslator();
  const email = str(form, "email", 191).toLowerCase();
  if (!isEmail(email)) return { error: t("invalid_email"), field: "email", values: { email }, at: Date.now() };
  const done: AuthState = { ok: t("reset_link_sent"), at: Date.now() };

  const ip = await clientIp();
  if (!rateLimit(`cust-forgot-ip:${ip}`, 5, 10 * 60).ok || !rateLimit(`cust-forgot:${email}`, 3, 10 * 60).ok) return done;

  const customer = await db.customer.findUnique({ where: { email } });
  if (!customer?.isActive) return done;

  const token = newToken();
  await db.passwordResetToken.deleteMany({ where: { kind: "CUSTOMER", email } });
  await db.passwordResetToken.create({ data: { kind: "CUSTOMER", email, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) } });

  const s = await getSettings();
  const appUrl = process.env.APP_URL?.replace(/\/+$/, "") || "http://localhost:3000";
  const link = `${appUrl}/reset-password/${token}?email=${encodeURIComponent(email)}`;
  await passwordResetEmail(email, {
    name: customer.name,
    link,
    subject: t("reset_mail_subject"),
    body: t("reset_mail_body", { store: s.store_name }),
    button: t("reset_mail_button"),
    ignore: t("reset_mail_ignore"),
  });
  return done;
}

export async function resetPassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const t = await getTranslator();
  const token = str(form, "token", 200);
  const email = str(form, "email", 191).toLowerCase();
  const password = String(form.get("password") ?? "");
  const values = { email };
  const fail = (error: string, field: string): AuthState => ({ error, field, values, at: Date.now() });

  if (!rateLimit(`cust-reset:${await clientIp()}`, 10, 10 * 60).ok) return fail(t("too_many"), "email");
  if (isDemoCustomer(email)) return fail(t("demo_account_locked"), "email");
  if (password.length < 8) return fail(t("password_short"), "password");
  if (password !== String(form.get("password_confirmation") ?? "")) return fail(t("password_mismatch"), "password");

  const row = token ? await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } }) : null;
  if (!row || row.kind !== "CUSTOMER" || row.email !== email || row.usedAt || row.expiresAt < new Date()) return fail(t("reset_link_invalid"), "email");
  const customer = await db.customer.findUnique({ where: { email } });
  if (!customer) return fail(t("reset_link_invalid"), "email");

  await db.$transaction([
    db.customer.update({ where: { id: customer.id }, data: { passwordHash: await hashPassword(password), emailVerifiedAt: customer.emailVerifiedAt ?? new Date() } }),
    db.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  // Sign out everywhere else, then sign in here.
  await destroyAllSessions("CUSTOMER", customer.id);
  if (!customer.isActive) redirect("/login");
  await createSession("CUSTOMER", customer.id);
  revalidatePath("/", "layout");
  redirect("/account?msg=reset");
}

export async function customerLogout(): Promise<void> {
  await destroySession("CUSTOMER");
  revalidatePath("/", "layout");
  redirect("/");
}
