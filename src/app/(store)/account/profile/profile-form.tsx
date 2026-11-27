"use client";

import { useActionState } from "react";
import { saveProfile, type AccountFormState } from "@/modules/customers/account-actions";

export type ProfileText = Record<
  "name" | "wa" | "change_number" | "email" | "business" | "new_password" | "confirm_password" | "new_pw_ph" | "save",
  string
>;

export function ProfileForm({ user, t }: { user: { name: string; phone: string; email: string; company: string; gstin: string }; t: ProfileText }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(saveProfile, {});
  const bad = (f: string) => (state.field === f ? { "aria-invalid": true as const } : {});

  return (
    <form action={action} className="acc-card grid gap-3.5">
      {state.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="form-ok" style={{ marginBottom: 0 }}>{state.ok}</p>}
      <div className="acc-two">
        <label className="acc-field">
          <span>{t.name}</span>
          <input name="name" className="input" required maxLength={120} autoComplete="name" defaultValue={user.name} {...bad("name")} />
        </label>
        <label className="acc-field">
          <span>{t.wa}</span>
          <input className="input bg-surface" value={user.phone ? `+91 ${user.phone}` : ""} readOnly />
          <small className="text-muted">{t.change_number}</small>
        </label>
      </div>
      <div className="acc-two">
        <label className="acc-field">
          <span>{t.email}</span>
          <input name="email" type="email" className="input" required maxLength={191} autoComplete="email" defaultValue={user.email} {...bad("email")} />
        </label>
        <label className="acc-field">
          <span>{t.business}</span>
          <input name="company" className="input" maxLength={191} autoComplete="organization" defaultValue={user.company} />
        </label>
      </div>
      <div className="acc-two">
        <label className="acc-field">
          <span>GSTIN</span>
          <input name="gstin" maxLength={15} className="input uppercase" placeholder="22AAAAA0000A1Z5" defaultValue={user.gstin} {...bad("gstin")} />
        </label>
        <div />
      </div>
      <div className="acc-two border-t border-line pt-3.5">
        <label className="acc-field">
          <span>{t.new_password}</span>
          <input name="password" type="password" autoComplete="new-password" minLength={8} className="input" placeholder={t.new_pw_ph} {...bad("password")} />
        </label>
        <label className="acc-field">
          <span>{t.confirm_password}</span>
          <input name="password_confirmation" type="password" autoComplete="new-password" minLength={8} className="input" />
        </label>
      </div>
      <div>
        <button className="btn btn-primary btn-sm" disabled={saving}>
          {t.save}
        </button>
      </div>
    </form>
  );
}
