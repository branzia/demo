"use client";

import { useActionState } from "react";
import { submitQuote, type QuoteFormState } from "@/modules/quotes/actions";
import { WhatsAppIcon } from "@/components/store/icons";

type Text = Record<
  "name" | "wa_number" | "email_optional" | "email_quote_ph" | "need_what" | "something_else" | "quantity" | "qty_ph" | "needed_by" | "details" | "details_ph" | "send_quote" | "ask_on_wa",
  string
>;

export function QuoteForm({
  t,
  categories,
  defaults,
  product,
  waHref,
}: {
  t: Text;
  categories: { id: number; label: string }[];
  defaults: { name?: string; phone?: string; email?: string; details?: string; categoryId?: number };
  product: { id: number } | null;
  waHref: string;
}) {
  const [state, action, pending] = useActionState<QuoteFormState, FormData>(submitQuote, {});
  const v = state.values;

  if (state.ok) {
    return (
      <div className="co-fields">
        <p className="form-ok" role="status">
          {state.ok}
        </p>
        <a className="btn btn-wa btn-block" href={waHref} target="_blank" rel="noopener">
          <WhatsAppIcon size={18} /> {t.ask_on_wa}
        </a>
      </div>
    );
  }

  return (
    <form action={action} className="co-fields">
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {product && <input type="hidden" name="product_id" value={product.id} />}
      {state.error && (
        <div className="form-error" role="alert">
          {state.error}
        </div>
      )}
      <div className="two">
        <label className="field">
          <span>{t.name}</span>
          <input name="name" className="input" required autoComplete="name" defaultValue={v?.name ?? defaults.name} />
        </label>
        <label className="field">
          <span>{t.wa_number}</span>
          <input name="phone" className="input" required inputMode="tel" autoComplete="tel" defaultValue={v?.phone ?? defaults.phone} />
        </label>
      </div>
      <label className="field">
        <span>{t.email_optional}</span>
        <input name="email" type="email" className="input" autoComplete="email" placeholder={t.email_quote_ph} defaultValue={v?.email ?? defaults.email} />
      </label>
      <label className="field">
        <span>{t.need_what}</span>
        <select name="category_id" className="input" defaultValue={v?.category_id ?? String(defaults.categoryId ?? categories[0]?.id ?? "")}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
          <option value="">{t.something_else}</option>
        </select>
      </label>
      <div className="two">
        <label className="field">
          <span>{t.quantity}</span>
          <input name="quantity" className="input" placeholder={t.qty_ph} defaultValue={v?.quantity} />
        </label>
        <label className="field">
          <span>{t.needed_by}</span>
          <input name="needed_by" type="date" min={new Date().toISOString().slice(0, 10)} className="input" defaultValue={v?.needed_by} />
        </label>
      </div>
      <label className="field">
        <span>{t.details}</span>
        <textarea name="details" rows={4} className="input" placeholder={t.details_ph} defaultValue={v?.details ?? defaults.details} />
      </label>
      <button className="btn btn-primary btn-block" type="submit" disabled={pending}>
        {t.send_quote}
      </button>
      <a className="btn btn-wa btn-block" href={waHref} target="_blank" rel="noopener">
        <WhatsAppIcon size={18} /> {t.ask_on_wa}
      </a>
    </form>
  );
}
