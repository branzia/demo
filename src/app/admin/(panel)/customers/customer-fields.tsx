import type { Customer } from "@/generated/prisma/client";
import { Checkbox, Field, Input } from "@/components/ui";

/** Fields of the "Edit details" slide-over. */
export function CustomerFields({ customer }: { customer: Customer }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Name" htmlFor="c-name" required>
        <Input id="c-name" name="name" defaultValue={customer.name} required maxLength={120} />
      </Field>
      <Field label="Phone" htmlFor="c-phone">
        <Input id="c-phone" name="phone" type="tel" defaultValue={customer.phone ?? ""} maxLength={15} />
      </Field>
      <Field label="Email" htmlFor="c-email">
        <Input id="c-email" name="email" type="email" defaultValue={customer.email ?? ""} />
      </Field>
      <Field label="Company" htmlFor="c-company">
        <Input id="c-company" name="company" defaultValue={customer.company ?? ""} maxLength={160} />
      </Field>
      <Field label="GSTIN" htmlFor="c-gstin">
        <Input id="c-gstin" name="gstin" defaultValue={customer.gstin ?? ""} maxLength={15} className="uppercase" />
      </Field>
      <div className="flex items-end pb-2">
        <Checkbox name="isActive" label="Can sign in" help="Untick to block this customer from signing in." defaultChecked={customer.isActive} />
      </div>
    </div>
  );
}
