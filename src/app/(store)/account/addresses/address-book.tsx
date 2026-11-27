"use client";

import { useActionState, useState } from "react";
import { deleteAddress, saveAddress, setDefaultAddress, type AccountFormState } from "@/modules/customers/account-actions";

type Addr = { id: number; label: string; line: string; city: string; pincode: string; isDefault: boolean };
type Edit = { id: string; label: string; line: string; city: string; pincode: string; isDefault: boolean };

export type AddressText = Record<
  | "title" | "lead" | "add" | "new" | "edit_t" | "label" | "pincode" | "line" | "city" | "use_default" | "save" | "cancel"
  | "default" | "edit" | "set_default" | "delete" | "none" | "pin" | "confirm",
  string
>;

export function AddressBook({ addresses, t, defaultCity }: { addresses: Addr[]; t: AddressText; defaultCity: string }) {
  const [edit, setEdit] = useState<Edit | null>(null);
  // Saved: close the form (the list re-renders from the server).
  const [state, action, saving] = useActionState<AccountFormState, FormData>(async (prev, form) => {
    const result = await saveAddress(prev, form);
    if (result.ok) setEdit(null);
    return result;
  }, {});

  const openNew = () => setEdit({ id: "", label: "Home", line: "", city: defaultCity, pincode: "", isDefault: addresses.length === 0 });

  return (
    <>
      <header className="acc-head">
        <div>
          <h1>{t.title}</h1>
          <p>{t.lead}</p>
        </div>
        {!edit && (
          <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
            {t.add}
          </button>
        )}
      </header>

      {state.ok && !edit && <p className="form-ok" style={{ marginBottom: 0 }}>{state.ok}</p>}

      {edit && (
        <form action={action} className="acc-card grid gap-3.5" key={edit.id || "new"}>
          <h3>{edit.id ? t.edit_t : t.new}</h3>
          {state.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
          <input type="hidden" name="id" value={edit.id} />
          <div className="acc-two">
            <label className="acc-field">
              <span>{t.label}</span>
              <input name="label" className="input" required maxLength={40} defaultValue={edit.label} />
            </label>
            <label className="acc-field">
              <span>{t.pincode}</span>
              <input name="pincode" className="input" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required defaultValue={edit.pincode} />
            </label>
          </div>
          <label className="acc-field">
            <span>{t.line}</span>
            <textarea name="line" rows={2} required maxLength={500} className="input" defaultValue={edit.line} />
          </label>
          <label className="acc-field">
            <span>{t.city}</span>
            <input name="city" className="input" maxLength={80} defaultValue={edit.city} />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="is_default" defaultChecked={edit.isDefault} className="accent-primary" /> {t.use_default}
          </label>
          <div className="row-btns">
            <button className="btn btn-primary btn-sm" disabled={saving}>
              {t.save}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>
              {t.cancel}
            </button>
          </div>
        </form>
      )}

      <div className="addr-grid">
        {addresses.length
          ? addresses.map((a) => (
              <div className="acc-card" key={a.id}>
                <div className="card-head">
                  <h3>{a.label}</h3>
                  {a.isDefault && <span className="sbadge sb-primary">{t.default}</span>}
                </div>
                <p>
                  {a.line}
                  {a.city && !a.line.toLowerCase().includes(a.city.toLowerCase()) ? `, ${a.city}` : ""}
                  <br />
                  {t.pin} {a.pincode}
                </p>
                <div className="row-btns mt-3 gap-4">
                  <button
                    type="button"
                    className="acc-link"
                    onClick={() => {
                      setEdit({ id: String(a.id), label: a.label, line: a.line, city: a.city, pincode: a.pincode, isDefault: a.isDefault });
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    {t.edit}
                  </button>
                  {!a.isDefault && (
                    <form action={setDefaultAddress}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="acc-link">{t.set_default}</button>
                    </form>
                  )}
                  <form action={deleteAddress}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="acc-link danger" onClick={(e) => !confirm(t.confirm) && e.preventDefault()}>
                      {t.delete}
                    </button>
                  </form>
                </div>
              </div>
            ))
          : !edit && (
              <div className="acc-card empty-state">
                <p>{t.none}</p>
              </div>
            )}
      </div>
    </>
  );
}
