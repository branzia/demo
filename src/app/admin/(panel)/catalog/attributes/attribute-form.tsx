"use client";

import { useActionState, useState } from "react";
import { saveAttribute } from "@/modules/catalog/attribute-actions";
import type { CustomOptionType } from "@/modules/catalog/types";
import { SwatchIcon } from "@heroicons/react/24/outline";
import { Button, ButtonLink, Card, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { FormStatus } from "@/components/form-status";

const TYPE_LABELS: Record<CustomOptionType, string> = {
  select: "Choice list (e.g. Gift wrap: Yes / No)",
  text: "Short text (e.g. Name to print)",
  textarea: "Long text (e.g. Gift message)",
  date: "Date (e.g. Delivery date)",
  file: "File upload (e.g. Your photo)",
};

type AttributeData = { id: number; name: string; type: CustomOptionType; multiple: boolean; values: string[]; sortOrder: number; isActive: boolean };

export function AttributeForm({ attribute }: { attribute?: AttributeData }) {
  const [state, action, pending] = useActionState(saveAttribute.bind(null, attribute?.id ?? null), undefined);
  const [type, setType] = useState<CustomOptionType>(attribute?.type ?? "select");
  const e = state?.errors;

  return (
    <form action={action} className="space-y-6">
      <FormStatus state={state} />
      <Card icon={SwatchIcon} title="Attribute" description="A reusable question you can attach to many products. Prices are set per product.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name (shown to customers)" htmlFor="name" error={e?.name}>
            <Input id="name" name="name" defaultValue={attribute?.name} required />
          </Field>
          <Field label="Type" htmlFor="type" error={e?.type}>
            <Select id="type" name="type" value={type} onChange={(ev) => setType(ev.target.value as CustomOptionType)}>
              {Object.entries(TYPE_LABELS).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </Select>
          </Field>
          {type === "select" && (
            <Field label="Choices" htmlFor="values" help="One per line. The first choice is the default." error={e?.values} className="sm:col-span-2">
              <Textarea id="values" name="values" defaultValue={attribute?.values.join("\n")} rows={5} />
            </Field>
          )}
          {type === "file" && (
            <div className="sm:col-span-2">
              <Checkbox name="multiple" label="Allow more than one file (e.g. front and back)" defaultChecked={attribute?.multiple} />
            </div>
          )}
          <Field label="Sort order" htmlFor="sortOrder">
            <Input id="sortOrder" name="sortOrder" type="number" min={0} defaultValue={attribute?.sortOrder ?? 0} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox name="isActive" label="Active" defaultChecked={attribute?.isActive ?? true} />
          </div>
        </div>
      </Card>
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : attribute ? "Save changes" : "Create"}</Button>
        <ButtonLink href="/admin/catalog/attributes" variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
