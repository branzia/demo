"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import { placeOrder, quoteCheckout, type PlaceOrderState } from "@/modules/checkout/actions";
import type { CheckoutCalc } from "@/modules/checkout/service";
import { formatInr } from "@/modules/catalog/pricing";
import type { CheckoutText } from "./checkout-text";

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/:(\w+)/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

type Props = {
  t: CheckoutText;
  initial: { delivery: string; pay: string; addressId: string; coupon: string; couponOk: string; phone: string };
  initialCalc: CheckoutCalc;
  user: { name: string; phone: string; email: string; company: string; gstin: string } | null;
  lines: { key: string; name: string; price: string | null }[];
  deliveries: { id: string; label: string; fee: string }[];
  payments: { id: string; label: string }[];
  addresses: { id: string; label: string }[];
  offers: { code: string; description: string }[];
  codNote: string;
  samplePrices: boolean;
  footNote: string;
};

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-xl! text-secondary-800">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-secondary font-store text-sm text-white">{n}</span>
      {children}
    </h3>
  );
}

const radioRow = "flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-line bg-white px-3.5 py-3 has-checked:border-primary has-checked:bg-primary-50";

export function CheckoutForm({ t, initial, initialCalc, user, lines, deliveries, payments, addresses, offers, codNote, samplePrices, footNote }: Props) {
  const [delivery, setDelivery] = useState<string>(initialCalc.delivery || initial.delivery);
  const [pay, setPay] = useState(initial.pay);
  const [addressId, setAddressId] = useState(initial.addressId);
  const [pincode, setPincode] = useState("");
  const [phone, setPhone] = useState(initial.phone);
  const [coupon, setCoupon] = useState(initial.couponOk);
  const [couponInput, setCouponInput] = useState("");
  const [showOffers, setShowOffers] = useState(false);
  const [calc, setCalc] = useState<CheckoutCalc>(initialCalc);
  const [loading, setLoading] = useState(false);
  const [state, formAction, placing] = useActionState<PlaceOrderState, FormData>(placeOrder, {});
  const seq = useRef(0);
  const errorRef = useRef<HTMLDivElement>(null);

  const pickup = delivery === "pickup";
  const needsShipping = calc.needsShipping;

  const payDisabled = (p: string, c = calc, d = delivery) => (p === "cod" && !c.cod.ok) || (p === "shop" && d !== "pickup");

  async function refresh(next: Partial<{ delivery: string; pay: string; addressId: string; pincode: string; coupon: string; phone: string }> = {}) {
    const input = { delivery, pay, addressId, pincode, coupon, phone, ...next };
    const id = ++seq.current;
    setLoading(true);
    try {
      const c = await quoteCheckout(input);
      if (id !== seq.current || !c) return;
      setCalc(c);
      // The chosen payment method is no longer allowed: move to the first one that is.
      if (payDisabled(input.pay, c, input.delivery)) {
        const first = payments.find((p) => !payDisabled(p.id, c, input.delivery));
        if (first) setPay(first.id);
      }
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (state.error) errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [state]);

  function applyCoupon(code = couponInput) {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setCoupon(c);
    setCouponInput(c);
    setShowOffers(false);
    void refresh({ coupon: c });
  }

  function removeCoupon() {
    setCoupon("");
    setCouponInput("");
    void refresh({ coupon: "" });
  }

  const total = calc.totalBeforeCod + (pay === "cod" && calc.cod.ok ? calc.cod.fee : 0);

  return (
    <form
      noValidate
      className="grid items-start gap-7 lg:grid-cols-[1fr_360px]"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      <div className="card space-y-6 p-5 sm:p-6">
        {state.error && (
          <div ref={errorRef} className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {state.error}
          </div>
        )}

        {/* 1. details */}
        <div>
          <Step n={1}>{t.your_details}</Step>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="name">
                {t.full_name}
              </label>
              <input id="name" name="name" className="input" required autoComplete="name" defaultValue={user?.name} aria-invalid={state.field === "name" || undefined} />
            </div>
            <div>
              <label className="field-label" htmlFor="phone">
                {t.wa_number}
              </label>
              <input
                id="phone"
                name="phone"
                className="input"
                required
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() => void refresh()}
                readOnly={Boolean(user?.phone)}
                aria-invalid={state.field === "phone" || undefined}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="company">
                {t.business}
              </label>
              <input id="company" name="company" className="input" autoComplete="organization" defaultValue={user?.company} />
            </div>
            <div>
              <label className="field-label" htmlFor="gstin">
                {t.gstin_label}
              </label>
              <input id="gstin" name="gstin" className="input uppercase" maxLength={15} defaultValue={user?.gstin} aria-invalid={state.field === "gstin" || undefined} />
            </div>
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="email">
                {t.email_optional}
              </label>
              <input id="email" name="email" type="email" className="input" autoComplete="email" defaultValue={user?.email} aria-invalid={state.field === "email" || undefined} />
            </div>
          </div>
        </div>

        {/* 2. delivery */}
        <div>
          <Step n={2}>{t.delivery}</Step>
          {!needsShipping && <p className="mb-3 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{t.no_shipping_note}</p>}
          <div className="grid gap-2.5" hidden={!needsShipping}>
            {deliveries.map((d) => (
              <label key={d.id} className={radioRow}>
                <input
                  type="radio"
                  name="delivery"
                  value={d.id}
                  checked={delivery === d.id}
                  onChange={() => {
                    setDelivery(d.id);
                    void refresh({ delivery: d.id });
                  }}
                  className="accent-primary"
                />
                <span className="flex-1">{d.label}</span>
                <em className="font-bold text-secondary not-italic">{d.fee}</em>
              </label>
            ))}
          </div>

          {!pickup && needsShipping && (
            <div className="mt-4 space-y-4">
              {addresses.length > 0 && (
                <div>
                  <label className="field-label" htmlFor="address_id">
                    {t.deliver_to}
                  </label>
                  <select
                    id="address_id"
                    name="address_id"
                    className="input"
                    value={addressId}
                    onChange={(e) => {
                      setAddressId(e.target.value);
                      void refresh({ addressId: e.target.value });
                    }}
                  >
                    {addresses.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                    <option value="">{t.new_address}</option>
                  </select>
                </div>
              )}
              {!addressId && (
                <div className="space-y-4">
                  <div>
                    <label className="field-label" htmlFor="address">
                      {t.delivery_addr}
                    </label>
                    <textarea id="address" name="address" rows={2} className="input" autoComplete="street-address" aria-invalid={state.field === "address" || undefined} />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="field-label" htmlFor="pincode">
                        {t.pincode}
                      </label>
                      <input
                        id="pincode"
                        name="pincode"
                        className="input"
                        inputMode="numeric"
                        maxLength={6}
                        autoComplete="postal-code"
                        value={pincode}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                          setPincode(v);
                          if (v.length === 6) void refresh({ pincode: v });
                        }}
                        aria-invalid={state.field === "pincode" || undefined}
                      />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="city">
                        {t.city}
                      </label>
                      <input id="city" name="city" className="input" autoComplete="address-level2" />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="address_label">
                        {t.save_as}
                      </label>
                      <input id="address_label" name="address_label" className="input" placeholder={t.save_as_ph} defaultValue="Home" />
                    </div>
                  </div>
                </div>
              )}
              {calc.deliveryError && <p className="rounded-xl bg-[#fdf0ea] px-3 py-2 text-sm text-[#a2441b]">{calc.deliveryError}</p>}
            </div>
          )}
        </div>

        {/* 3. payment */}
        <div>
          <Step n={3}>{t.payment}</Step>
          {payments.length === 0 && <p className="rounded-xl bg-[#fdf0ea] px-3 py-2 text-sm text-[#a2441b]">{t.no_payment_methods}</p>}
          <div className="grid gap-2.5">
            {payments.map((p) => {
              const off = payDisabled(p.id);
              return (
                <label key={p.id} className={`${radioRow} ${off ? "cursor-not-allowed opacity-60" : ""}`}>
                  <input type="radio" name="pay" value={p.id} checked={pay === p.id} disabled={off} onChange={() => setPay(p.id)} className="accent-primary" />
                  <span className="grid flex-1">
                    <b>{p.label}</b>
                    {p.id === "cod" &&
                      (calc.cod.ok ? (
                        <small className="text-muted">{calc.cod.fee ? fill(t.cod_fee_note, { fee: calc.fmt.codFee }) : t.cod_arrive}</small>
                      ) : (
                        <small className="text-[#a2441b]">{calc.cod.reason}</small>
                      ))}
                    {p.id === "shop" && !pickup && <small className="text-[#a2441b]">{t.only_pickup}</small>}
                  </span>
                </label>
              );
            })}
          </div>
          {pay === "cod" && codNote && <p className="mt-3 rounded-xl border border-dashed border-accent bg-[#fff7e6] px-3 py-2 text-sm text-muted">{codNote}</p>}
        </div>
      </div>

      {/* summary */}
      <aside className="card p-5 lg:sticky lg:top-24">
        <h3 className="mb-2 text-xl! text-secondary-800">{t.order_summary}</h3>
        {lines.map((l) => (
          <div key={l.key} className="flex justify-between gap-3 border-b border-dashed border-line py-1.5 text-sm">
            <span>{l.name}</span>
            <b className="whitespace-nowrap">{l.price ?? t.quote}</b>
          </div>
        ))}

        <div className="my-3 rounded-xl border border-dashed border-[#d9cbb6] bg-[#fffaf2] p-3">
          <input type="hidden" name="coupon" value={calc.couponOk ? coupon : ""} />
          {calc.couponOk ? (
            <div className="flex items-center justify-between gap-2">
              <span className="grid">
                <span>
                  🏷️ <b>{calc.couponCode}</b> {t.applied}
                </span>
                {calc.couponDesc && <small className="text-muted">{calc.couponDesc}</small>}
              </span>
              <button type="button" className="cursor-pointer text-sm text-secondary underline" onClick={removeCoupon}>
                {t.remove}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyCoupon();
                  }
                }}
                className="input min-w-0 font-bold tracking-wider uppercase"
                placeholder={t.coupon_ph}
                autoComplete="off"
                aria-label={t.coupon_ph}
              />
              <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => applyCoupon()}>
                {t.apply}
              </button>
            </div>
          )}
          {coupon && calc.couponMessage && <p className={`mt-1.5 text-sm ${calc.couponOk ? "text-green-700" : "text-red-700"}`}>{calc.couponMessage}</p>}
          {offers.length > 0 && !calc.couponOk && (
            <>
              <button type="button" className="mt-1.5 cursor-pointer text-sm text-secondary underline" onClick={() => setShowOffers((v) => !v)}>
                {t.view_offers}
              </button>
              {showOffers && (
                <div className="mt-2 grid gap-1.5">
                  {offers.map((o) => (
                    <button
                      key={o.code}
                      type="button"
                      onClick={() => applyCoupon(o.code)}
                      className="grid cursor-pointer rounded-lg border border-line bg-white px-2.5 py-2 text-left hover:border-primary"
                    >
                      <b className="tracking-wide text-primary">{o.code}</b>
                      <span className="text-sm text-muted">{o.description}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div aria-live="polite" className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <div className="flex justify-between border-b border-dashed border-line py-1.5">
            <span>{t.subtotal}</span>
            <b>{calc.fmt.subtotal}</b>
          </div>
          {calc.designFee > 0 && (
            <div className="flex justify-between border-b border-dashed border-line py-1.5">
              <span>{t.design_fee}</span>
              <b>{calc.fmt.designFee}</b>
            </div>
          )}
          {calc.discount > 0 && (
            <div className="flex justify-between border-b border-dashed border-line py-1.5">
              <span>{t.coupon}</span>
              <b className="text-green-700">{calc.fmt.discount}</b>
            </div>
          )}
          {needsShipping && (
            <div className="flex justify-between border-b border-dashed border-line py-1.5">
              <span>{t.delivery}</span>
              <b>{calc.fmt.delivery}</b>
            </div>
          )}
          {pay === "cod" && calc.cod.ok && calc.cod.fee > 0 && (
            <div className="flex justify-between border-b border-dashed border-line py-1.5">
              <span>{t.cod_handling}</span>
              <b>{calc.fmt.codFee}</b>
            </div>
          )}
          <div className="flex justify-between py-2 text-xl">
            <span>{t.total}</span>
            <b>{formatInr(total)}</b>
          </div>
          {calc.hasQuote && <p className="text-xs text-muted">{t.quote_note_co}</p>}
        </div>
        {samplePrices && <p className="mt-1 text-xs text-muted">{t.sample_note}</p>}

        <button className="btn btn-primary mt-4 w-full" type="submit" disabled={placing || loading || payments.length === 0}>
          {pay === "razorpay" && total > 0 ? fill(t.pay_now, { amount: formatInr(total) }) : t.place_order}
        </button>
        <p className="mt-2 text-xs text-muted">{footNote}</p>
      </aside>
    </form>
  );
}
