"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { addToCart, type AddToCartState } from "@/modules/cart/actions";
import { addOnsFor, discountPercentFor, formatInr, unitPriceFor, type OptionAnswer } from "@/modules/catalog/pricing";
import type { ProductDetail } from "@/modules/storefront/catalog";
import { WhatsAppIcon } from "@/components/store/icons";

export type BuyText = Record<
  | "sample_note" | "requirements" | "requirements_ph" | "add_quote" | "ask_on_wa" | "quantity" | "notes_label" | "notes_ph"
  | "add_cart" | "each" | "unavailable" | "sold_out" | "only_left" | "bulk_tier" | "choose" | "upload_help" | "upload_multi"
  | "variant_unavailable" | "bought_together" | "this_item" | "add_all" | "combo_total" | "you_save" | "choose_options_link"
  | "design_upload" | "design_me" | "view_cart",
  string
>;

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/:(\w+)/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

export function ProductBuy({
  product: p,
  t,
  waHref,
  waMsg,
  samplePrices,
  designFee,
  assurances,
}: {
  product: ProductDetail;
  t: BuyText;
  waHref: string;
  waMsg: string;
  samplePrices: boolean;
  designFee: number;
  assurances: string[];
}) {
  const first = p.variants[0]?.options ?? {};
  const [picked, setPicked] = useState<string[]>(() => p.options.map((o) => first[o.name] ?? o.values[0] ?? ""));
  const [answers, setAnswers] = useState<Record<number, OptionAnswer>>(() =>
    Object.fromEntries(p.customOptions.flatMap((o, i) => (o.type === "select" && o.required ? [[i, "0"]] : []))),
  );
  const [qty, setQty] = useState(1);
  const [withIds, setWithIds] = useState<number[]>(() => p.combos.filter((c) => c.oneClick).map((c) => c.id));
  const [design, setDesign] = useState<"" | "design_me">("");
  const [state, action, pending] = useActionState<AddToCartState, FormData>(addToCart, {});

  const variant = useMemo(
    () => p.variants.find((v) => p.options.every((o, i) => String(v.options[o.name] ?? "") === picked[i])) ?? null,
    [p, picked],
  );
  const [img, setImg] = useState(p.image);
  const images = [p.image, ...p.gallery].filter((x): x is string => Boolean(x));

  const q = Math.max(1, Math.floor(qty) || 1);
  const pct = discountPercentFor(p.discounts, q);
  const unit = variant?.price == null ? null : unitPriceFor(variant.price, addOnsFor(p.customOptions, answers), p.discounts, q);
  const total = unit === null ? null : unit * q + (design === "design_me" ? designFee : 0);
  const picks = p.combos.filter((c) => withIds.includes(c.id));
  const comboSaving = picks.reduce((s, c) => s + c.discount, 0);
  const comboTotal = total === null ? null : total + picks.reduce((s, c) => s + c.price, 0) - comboSaving;

  const canBuy = p.available && !p.soldOut;
  const lowStock = variant?.stock != null && variant.stock <= 10;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1.1fr_1fr]">
      {/* gallery */}
      <div>
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {(variant?.image ?? img) ? <img src={variant?.image ?? img!} alt={p.label} className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] w-full bg-surface" />}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto">
            {images.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setImg(g)}
                className={`h-20 w-24 shrink-0 overflow-hidden rounded-lg border ${g === img ? "border-secondary" : "border-line"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* details */}
      <div className="card p-6">
        <h1 className="text-3xl! text-secondary-800 sm:text-4xl!">{p.label}</h1>
        {p.altLabel && <p className="ta-alt mt-1 text-lg">{p.altLabel}</p>}
        {p.description && <p className="mt-3 whitespace-pre-line">{p.description}</p>}

        <form action={action} className="mt-4 space-y-4">
          <input type="hidden" name="productId" value={p.id} />

          {!p.isQuote && (
            <div>
              <span className="block font-head text-4xl font-bold text-secondary-800">{canBuy ? (total === null ? "—" : formatInr(total)) : formatInr(p.fromPrice)}</span>
              <span className="text-sm text-muted">
                {variant?.mrp != null && unit !== null && variant.mrp > unit && <s className="mr-1">{formatInr(variant.mrp)}</s>}
                {q > 1 && unit !== null && `${formatInr(unit)} ${t.each}`}
                {pct > 0 && <span className="ml-1 font-bold text-green-700">−{pct}%</span>}
              </span>
              {samplePrices && <p className="text-xs text-muted">{t.sample_note}</p>}
            </div>
          )}

          {p.options.map((o, i) => (
            <div key={o.name}>
              <label className="field-label" htmlFor={`opt-${i}`}>
                {o.name}
                <span className="text-red-600"> *</span>
              </label>
              <select
                id={`opt-${i}`}
                name={`opt_${i}`}
                className="input"
                value={picked[i]}
                onChange={(e) => setPicked((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
                required
              >
                {o.values.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {p.options.length > 0 && !variant && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t.variant_unavailable}</p>}

          {p.customOptions.map((o, i) => {
            const id = `custom-${i}`;
            const set = (v: OptionAnswer) => setAnswers((a) => ({ ...a, [i]: v }));
            const extra = !p.isQuote && o.type !== "select" && o.price > 0 ? ` (+${formatInr(o.price)})` : "";
            return (
              <div key={i}>
                <label className="field-label" htmlFor={id}>
                  {o.label}
                  {extra}
                  {o.required && <span className="text-red-600"> *</span>}
                </label>
                {o.type === "select" ? (
                  <select id={id} name={`ans_${i}`} className="input" required={o.required} value={String(answers[i] ?? "")} onChange={(e) => set(e.target.value)}>
                    {!o.required && <option value="">{t.choose}</option>}
                    {o.values.map((v, j) => (
                      <option key={j} value={j}>
                        {v.label}
                        {!p.isQuote && v.price > 0 ? ` (+${formatInr(v.price)})` : ""}
                      </option>
                    ))}
                  </select>
                ) : o.type === "textarea" ? (
                  <textarea id={id} name={`ans_${i}`} rows={3} className="input" maxLength={2000} required={o.required} onChange={(e) => set(e.target.value)} />
                ) : o.type === "date" ? (
                  <input id={id} type="date" name={`ans_${i}`} className="input" min={new Date().toISOString().slice(0, 10)} required={o.required} onChange={(e) => set(e.target.value)} />
                ) : o.type === "file" ? (
                  <>
                    <input
                      id={id}
                      type="file"
                      name={`ans_${i}`}
                      multiple={o.multiple}
                      accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.svg"
                      required={o.required}
                      onChange={(e) => set(Array.from(e.target.files ?? []).map((f) => f.name))}
                      className="input file:mr-3 file:rounded-full file:border-0 file:bg-secondary-100 file:px-3 file:py-1 file:font-bold file:text-secondary"
                    />
                    <p className="mt-1 text-xs text-muted">
                      {t.upload_help} {o.multiple && t.upload_multi}
                    </p>
                  </>
                ) : (
                  <input id={id} name={`ans_${i}`} className="input" maxLength={255} required={o.required} onChange={(e) => set(e.target.value)} />
                )}
              </div>
            );
          })}

          {p.allowsDesign && !p.isQuote && (
            <div className="rounded-xl border border-dashed border-line p-3">
              <label className="field-label" htmlFor="designFile">
                {t.design_upload}
              </label>
              <input
                id="designFile"
                type="file"
                name="designFile"
                multiple
                disabled={design === "design_me"}
                accept=".jpg,.jpeg,.png,.webp,.pdf,.svg"
                className="input file:mr-3 file:rounded-full file:border-0 file:bg-secondary-100 file:px-3 file:py-1 file:font-bold file:text-secondary"
              />
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" name="design" value="design_me" checked={design === "design_me"} onChange={(e) => setDesign(e.target.checked ? "design_me" : "")} className="accent-primary" />
                {fill(t.design_me, { fee: formatInr(designFee) })}
              </label>
            </div>
          )}

          {!p.isQuote && (
            <div>
              <label className="field-label" htmlFor="qty">
                {t.quantity}
              </label>
              <input
                id="qty"
                type="number"
                name="qty"
                min={1}
                max={variant?.stock ?? 100000}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="input w-32!"
              />
              {lowStock && variant!.stock! > 0 && <p className="mt-1 text-xs font-medium text-amber-700">{fill(t.only_left, { qty: variant!.stock! })}</p>}
              {p.discounts.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.discounts.map((d) => (
                    <span key={d.minQty} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${q >= d.minQty ? "bg-green-600 text-white" : "bg-green-50 text-green-700"}`}>
                      {fill(t.bulk_tier, { qty: d.minQty, pct: d.percent })}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="field-label" htmlFor="notes">
              {p.isQuote ? t.requirements : t.notes_label}
            </label>
            <textarea id="notes" name="notes" rows={3} className="input" placeholder={p.isQuote ? t.requirements_ph : t.notes_ph} required={p.isQuote} />
          </div>

          {state.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{state.error}</p>}
          {state.ok && (
            <p key={state.at} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800" role="status">
              <span>{state.ok}</span>
              <Link href="/cart" className="font-bold underline">
                {t.view_cart} →
              </Link>
            </p>
          )}

          {p.soldOut && p.available ? (
            <button className="btn btn-off w-full" type="button" disabled>
              {t.sold_out}
            </button>
          ) : p.available ? (
            <button className="btn btn-primary w-full" type="submit" disabled={!variant || pending}>
              {p.isQuote ? t.add_quote : t.add_cart}
            </button>
          ) : (
            <button className="btn btn-off w-full" type="button" disabled>
              {t.unavailable}
            </button>
          )}
          <a className="btn btn-ghost w-full" href={waHref} data-wa-msg={waMsg} target="_blank" rel="noopener">
            <WhatsAppIcon /> {t.ask_on_wa}
          </a>

          {p.combos.length > 0 && canBuy && (
            <div className="rounded-2xl border border-line bg-white p-4">
              <h3 className="text-lg! font-bold text-secondary-800">{t.bought_together}</h3>
              <div className="mt-3 flex items-center gap-2 overflow-x-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image && <img src={p.image} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover ring-1 ring-line" />}
                {p.combos.map((c) => (
                  <span key={c.id} className="flex shrink-0 items-center gap-2">
                    <span className="text-xl font-bold text-muted">+</span>
                    <Link href={`/p/${c.slug}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {c.image && <img src={c.image} alt={c.label} className="h-16 w-16 rounded-lg object-cover ring-1 ring-line" />}
                    </Link>
                  </span>
                ))}
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <input type="checkbox" checked disabled className="accent-primary" />
                  <span className="flex-1">
                    <b>{t.this_item}:</b> {p.label}
                  </span>
                  <span className="font-bold">{total === null ? "—" : formatInr(total)}</span>
                </li>
                {p.combos.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    {c.oneClick ? (
                      <>
                        <input
                          type="checkbox"
                          name="with"
                          value={c.id}
                          id={`with-${c.id}`}
                          checked={withIds.includes(c.id)}
                          onChange={(e) => setWithIds((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id)))}
                          className="accent-primary"
                        />
                        <label htmlFor={`with-${c.id}`} className="flex-1">
                          {c.label}
                        </label>
                      </>
                    ) : (
                      <>
                        <span className="w-[13px]" />
                        <span className="flex-1">
                          {c.label} ·{" "}
                          <Link href={`/p/${c.slug}`} className="font-bold text-primary underline">
                            {t.choose_options_link} →
                          </Link>
                        </span>
                      </>
                    )}
                    <span className="text-right">
                      {c.discount > 0 && <s className="mr-1 text-muted">{formatInr(c.price)}</s>}
                      <b>{formatInr(Math.max(0, c.price - c.discount))}</b>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-line pt-3">
                <div>
                  <span className="block text-xs text-muted">{t.combo_total}</span>
                  <b className="text-xl text-secondary-800">{comboTotal === null ? "—" : formatInr(comboTotal)}</b>
                  {comboSaving > 0 && (
                    <span className="ml-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-bold text-green-700">{fill(t.you_save, { amount: formatInr(comboSaving) })}</span>
                  )}
                </div>
                <button className="btn btn-primary" type="submit" name="mode" value="combo" disabled={!variant || !withIds.length || pending}>
                  {t.add_all}
                </button>
              </div>
            </div>
          )}
        </form>

        {assurances.length > 0 && (
          <ul className="mt-4 space-y-1 text-[0.92rem] text-muted">
            {assurances.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
