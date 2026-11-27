"use client";

import { useActionState, useRef, useState } from "react";
import { CalendarDaysIcon, FunnelIcon, ReceiptPercentIcon, SparklesIcon, TicketIcon } from "@heroicons/react/24/outline";
import { saveCoupon } from "@/modules/coupons/admin-actions";
import { AffixInput, Button, ButtonLink, Card, Checkbox, Field, Input, Select } from "@/components/ui";
import { FormStatus } from "@/components/form-status";

export type CouponData = {
  id: number;
  code: string;
  description: string | null;
  type: "percent" | "fixed" | "free_delivery";
  value: number;
  maxDiscount: number | null;
  minOrder: number | null;
  categoryIds: number[];
  firstOrderOnly: boolean;
  perCustomer: number | null;
  usageLimit: number | null;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
  isPublic: boolean;
};

export function CouponForm({ coupon, categories }: { coupon?: CouponData; categories: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState(saveCoupon.bind(null, coupon?.id ?? null), undefined);
  const [type, setType] = useState(coupon?.type ?? "percent");
  const code = useRef<HTMLInputElement>(null);
  const e = state?.errors;

  const generate = () => {
    if (!code.current) return;
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const tail = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => chars[n % chars.length]).join("");
    code.current.value = `${(code.current.value || "SAVE").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30)}${tail}`;
  };

  return (
    <form action={action} className="space-y-6">
      <FormStatus state={state} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card icon={TicketIcon} title="Coupon" description="The code customers type at checkout.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Code" htmlFor="code" required error={e?.code}>
                <div className="flex rounded-lg bg-white shadow-sm ring-1 ring-inset ring-gray-950/10 focus-within:ring-2 focus-within:ring-primary-600">
                  <input
                    ref={code}
                    id="code"
                    name="code"
                    required
                    maxLength={40}
                    defaultValue={coupon?.code}
                    className="block w-full min-w-0 rounded-lg border-0 bg-transparent px-3 py-2 text-sm uppercase text-gray-950 focus:ring-0 focus:outline-none"
                  />
                  <button type="button" onClick={generate} title="Generate" aria-label="Generate a code" className="flex items-center border-l border-gray-950/10 px-3 text-gray-400 hover:text-primary-600">
                    <SparklesIcon className="size-5" />
                  </button>
                </div>
              </Field>
              <Field label="Description" htmlFor="description" help="Shown to customers." error={e?.description}>
                <Input id="description" name="description" maxLength={191} defaultValue={coupon?.description ?? ""} placeholder="10% off your first order" />
              </Field>
            </div>
          </Card>

          <Card icon={ReceiptPercentIcon} title="Discount">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Type" htmlFor="type" required>
                <Select id="type" name="type" value={type} onChange={(ev) => setType(ev.target.value as CouponData["type"])}>
                  <option value="percent">% off</option>
                  <option value="fixed">₹ off</option>
                  <option value="free_delivery">Free delivery</option>
                </Select>
              </Field>
              {type !== "free_delivery" && (
                <Field label="Value" htmlFor="value" required error={e?.value}>
                  <AffixInput
                    id="value"
                    name="value"
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    defaultValue={coupon?.value ?? 0}
                    {...(type === "percent" ? { suffix: "%" } : { prefix: "₹" })}
                  />
                </Field>
              )}
              {type === "percent" && (
                <Field label="Max discount" htmlFor="maxDiscount" error={e?.maxDiscount}>
                  <AffixInput id="maxDiscount" name="maxDiscount" type="number" min={0} step="0.01" prefix="₹" defaultValue={coupon?.maxDiscount ?? ""} />
                </Field>
              )}
            </div>
          </Card>

          <Card icon={FunnelIcon} title="Conditions" description="Leave blank to allow every order.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Minimum order (eligible items)" htmlFor="minOrder" error={e?.minOrder}>
                <AffixInput id="minOrder" name="minOrder" type="number" min={0} step="0.01" prefix="₹" defaultValue={coupon?.minOrder ?? ""} />
              </Field>
              <Field label="Only for categories" help="Tick none for all products.">
                <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg p-3 ring-1 ring-inset ring-gray-950/10">
                  {categories.map((c) => (
                    <Checkbox key={c.id} name="categoryIds" value={c.id} label={c.name} defaultChecked={coupon?.categoryIds.includes(c.id)} />
                  ))}
                </div>
              </Field>
              <Checkbox name="firstOrderOnly" label="First order only" help="Only customers who have never ordered before." defaultChecked={coupon?.firstOrderOnly} />
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card title="Status">
            <div className="space-y-4">
              <Checkbox name="isActive" label="Active" help="Untick to stop the code working." defaultChecked={coupon?.isActive ?? true} />
              <Checkbox name="isPublic" label="Show in offers list" help="Untick for a secret code you share yourself." defaultChecked={coupon?.isPublic ?? true} />
            </div>
          </Card>
          <Card icon={CalendarDaysIcon} title="Limits & schedule">
            <div className="space-y-4">
              <Field label="Total uses allowed" htmlFor="usageLimit" error={e?.usageLimit}>
                <Input id="usageLimit" name="usageLimit" type="number" min={1} placeholder="Unlimited" defaultValue={coupon?.usageLimit ?? ""} />
              </Field>
              <Field label="Uses per customer" htmlFor="perCustomer" error={e?.perCustomer}>
                <Input id="perCustomer" name="perCustomer" type="number" min={1} placeholder="Unlimited" defaultValue={coupon?.perCustomer ?? ""} />
              </Field>
              <Field label="Starts" htmlFor="startsAt" error={e?.startsAt}>
                <Input id="startsAt" name="startsAt" type="date" defaultValue={coupon?.startsAt} />
              </Field>
              <Field label="Expires" htmlFor="expiresAt" error={e?.expiresAt}>
                <Input id="expiresAt" name="expiresAt" type="date" defaultValue={coupon?.expiresAt} />
              </Field>
            </div>
          </Card>
        </div>
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : coupon ? "Save changes" : "Create"}</Button>
        <ButtonLink href="/admin/coupons" variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
