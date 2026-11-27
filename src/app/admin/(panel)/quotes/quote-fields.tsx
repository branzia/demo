import { CurrencyRupeeIcon, DocumentTextIcon, UserIcon } from "@heroicons/react/24/outline";
import type { QuoteRequest } from "@/generated/prisma/client";
import { QUOTE_STATUS } from "@/modules/orders/status";
import { AffixInput, Field, Input, Select, Textarea, type Icon } from "@/components/ui";

export const QUOTE_SOURCES = { web: "Website", instagram: "Instagram", facebook: "Facebook", whatsapp: "WhatsApp", phone: "Phone / walk-in" } as const;

function Section({ icon: IconCmp, title, children }: { icon: Icon; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl ring-1 ring-gray-950/5">
      <header className="flex items-center gap-2 border-b border-gray-200 px-4 py-3">
        <IconCmp className="size-5 text-gray-400" aria-hidden />
        <h3 className="text-sm font-semibold text-gray-950">{title}</h3>
      </header>
      <div className="grid gap-4 p-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

/** Fields of the add / edit enquiry slide-over (same three sections as the original panel). */
export function QuoteFields({
  quote,
  categories,
  products,
  idPrefix,
}: {
  quote?: QuoteRequest;
  categories: { id: number; name: string }[];
  products: { id: number; name: string }[];
  idPrefix: string;
}) {
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <>
      <Section icon={UserIcon} title="Customer">
        <Field label="Name" htmlFor={id("name")} required>
          <Input id={id("name")} name="name" defaultValue={quote?.name} required maxLength={120} />
        </Field>
        <Field label="Phone" htmlFor={id("phone")}>
          <Input id={id("phone")} name="phone" type="tel" defaultValue={quote?.phone ?? ""} maxLength={15} />
        </Field>
        <Field label="Email" htmlFor={id("email")}>
          <Input id={id("email")} name="email" type="email" defaultValue={quote?.email ?? ""} />
        </Field>
        <Field label="Came from" htmlFor={id("source")}>
          <Select id={id("source")} name="source" defaultValue={quote?.source && quote.source in QUOTE_SOURCES ? quote.source : "phone"}>
            {Object.entries(QUOTE_SOURCES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
      </Section>

      <Section icon={DocumentTextIcon} title="What they want">
        <Field label="Category" htmlFor={id("cat")}>
          <Select id={id("cat")} name="categoryId" defaultValue={quote?.categoryId ?? ""}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Product" htmlFor={id("product")}>
          <Select id={id("product")} name="productId" defaultValue={quote?.productId ?? ""}>
            <option value="">—</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Subject" htmlFor={id("subject")} className="sm:col-span-2">
          <Input id={id("subject")} name="subject" defaultValue={quote?.subject ?? ""} placeholder="e.g. 50 gift hampers for an office event" maxLength={191} />
        </Field>
        <Field label="Quantity" htmlFor={id("qty")}>
          <Input id={id("qty")} name="quantity" defaultValue={quote?.quantity ?? ""} maxLength={60} />
        </Field>
        <Field label="Needed by" htmlFor={id("needed")}>
          <Input id={id("needed")} name="neededBy" type="date" defaultValue={quote?.neededBy ? quote.neededBy.toISOString().slice(0, 10) : ""} />
        </Field>
        <Field label="Details" htmlFor={id("details")} className="sm:col-span-2">
          <Textarea id={id("details")} name="details" rows={3} defaultValue={quote?.details ?? ""} />
        </Field>
      </Section>

      <Section icon={CurrencyRupeeIcon} title="Our quote">
        <Field label="Status" htmlFor={id("status")} required>
          <Select id={id("status")} name="status" defaultValue={quote?.status ?? "new"} required>
            {Object.entries(QUOTE_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Quoted amount" htmlFor={id("amount")}>
          <AffixInput id={id("amount")} name="quotedAmount" type="number" min={0} step="0.01" prefix="₹" defaultValue={quote?.quotedAmount ? Number(quote.quotedAmount) : ""} />
        </Field>
        <Field label="Notes" htmlFor={id("notes")} help="Private — the customer can’t see these." className="sm:col-span-2">
          <Textarea id={id("notes")} name="adminNotes" rows={2} className="min-h-0" defaultValue={quote?.adminNotes ?? ""} />
        </Field>
      </Section>
    </>
  );
}
