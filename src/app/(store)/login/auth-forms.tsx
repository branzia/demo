"use client";

import Link from "next/link";
import { useActionState } from "react";
import { customerLogin, customerRegister, requestPasswordReset, resetPassword, type AuthState } from "@/modules/customers/auth-actions";

/** Sign-in, sign-up, forgot-password and reset-password forms (the original shop's login card). */

export type AuthText = Record<
  | "email" | "password" | "remember" | "forgot" | "log_in" | "name" | "wa" | "confirm" | "create" | "new_password"
  | "send_link" | "save_password" | "demo_note",
  string
>;

const errorLine = (state: AuthState, field: string) =>
  state.error && state.field === field ? <p className="mt-1 text-sm text-red-700">{state.error}</p> : null;
const generalError = (state: AuthState, fields: string[]) =>
  state.error && !fields.includes(state.field ?? "") ? <p className="form-error">{state.error}</p> : null;

export function LoginForm({ t, next, demo }: { t: AuthText; next: string; demo?: { email: string; password: string } | null }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(customerLogin, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      {demo && !state.error && <p className="form-ok">{t.demo_note}</p>}
      {generalError(state, ["email", "password"])}
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="field-label" htmlFor="email">{t.email}</label>
        <input id="email" name="email" type="email" autoComplete="email" required autoFocus={!demo} className="input" defaultValue={state.values?.email ?? demo?.email} key={state.at} />
        {errorLine(state, "email")}
      </div>
      <div>
        <label className="field-label" htmlFor="password">{t.password}</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" defaultValue={demo?.password} />
        {errorLine(state, "password")}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="remember" className="h-4 w-4 accent-plum-700" defaultChecked /> {t.remember}
        </label>
        <Link href="/forgot-password" className="text-sm text-secondary underline">
          {t.forgot}
        </Link>
      </div>
      <button className="btn btn-primary w-full" disabled={pending}>
        {t.log_in}
      </button>
    </form>
  );
}

export function RegisterForm({ t, next }: { t: AuthText; next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(customerRegister, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="mt-6 space-y-4" key={state.at}>
      {generalError(state, ["name", "email", "phone", "password"])}
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="field-label" htmlFor="name">{t.name}</label>
        <input id="name" name="name" autoComplete="name" required autoFocus maxLength={120} className="input" defaultValue={v.name} />
        {errorLine(state, "name")}
      </div>
      <div>
        <label className="field-label" htmlFor="email">{t.email}</label>
        <input id="email" name="email" type="email" autoComplete="email" required maxLength={191} className="input" defaultValue={v.email} />
        {errorLine(state, "email")}
      </div>
      <div>
        <label className="field-label" htmlFor="phone">{t.wa}</label>
        <div className="flex items-center overflow-hidden rounded-[10px] border border-[#d9cbb6] bg-white focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40">
          <b className="border-r border-line px-3 text-muted">+91</b>
          <input id="phone" name="phone" inputMode="numeric" maxLength={10} autoComplete="tel-national" required className="w-full px-3 py-2.5 outline-none" defaultValue={v.phone} />
        </div>
        {errorLine(state, "phone")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="password">{t.password}</label>
          <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className="input" />
        </div>
        <div>
          <label className="field-label" htmlFor="password_confirmation">{t.confirm}</label>
          <input id="password_confirmation" name="password_confirmation" type="password" autoComplete="new-password" required minLength={8} className="input" />
        </div>
      </div>
      {errorLine(state, "password")}
      <button className="btn btn-primary w-full" disabled={pending}>
        {t.create}
      </button>
    </form>
  );
}

export function ForgotForm({ t }: { t: AuthText }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      {state.ok && <p className="form-ok">{state.ok}</p>}
      <div>
        <label className="field-label" htmlFor="email">{t.email}</label>
        <input id="email" name="email" type="email" autoComplete="email" required autoFocus className="input" defaultValue={state.values?.email} />
        {errorLine(state, "email")}
      </div>
      <button className="btn btn-primary w-full" disabled={pending}>
        {t.send_link}
      </button>
    </form>
  );
}

export function ResetForm({ t, token, email }: { t: AuthText; token: string; email: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(resetPassword, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label className="field-label" htmlFor="email">{t.email}</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" defaultValue={state.values?.email ?? email} />
        {errorLine(state, "email")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="password">{t.new_password}</label>
          <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} autoFocus className="input" />
        </div>
        <div>
          <label className="field-label" htmlFor="password_confirmation">{t.confirm}</label>
          <input id="password_confirmation" name="password_confirmation" type="password" autoComplete="new-password" required minLength={8} className="input" />
        </div>
      </div>
      {errorLine(state, "password")}
      <button className="btn btn-primary w-full" disabled={pending}>
        {t.save_password}
      </button>
    </form>
  );
}
