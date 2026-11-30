"use client";

import { useState } from "react";
import { PlusIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { AffixInput, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";

/** Fields of the Add / Edit contact slide-over (inside an ActionModal form). */
export function ContactFields({
  contact,
  groups,
}: {
  contact?: { name: string | null; phone: string; consentStatus: string; consentNote: string | null; isInvalid: boolean; groupIds: number[]; fields: Record<string, string> };
  groups: { id: number; name: string }[];
}) {
  const [consent, setConsent] = useState(contact?.consentStatus ?? "unknown");
  const [rows, setRows] = useState<[string, string][]>(() => Object.entries(contact?.fields ?? {}));
  const [showFields, setShowFields] = useState(rows.length > 0);
  const id = contact ? "e" : "n";
  return (
    <>
      <h3 className="text-sm font-semibold text-gray-950">Contact</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor={`${id}-name`}>
          <Input id={`${id}-name`} name="name" maxLength={120} defaultValue={contact?.name ?? ""} />
        </Field>
        <Field label="WhatsApp number" htmlFor={`${id}-phone`} required>
          <AffixInput id={`${id}-phone`} name="phone" prefix="+91" type="tel" placeholder="98765 43210" defaultValue={contact?.phone ?? ""} required />
        </Field>
      </div>
      {groups.length > 0 && (
        <Field label="Groups">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {groups.map((g) => (
              <Checkbox key={g.id} name="groupIds" value={g.id} label={g.name} defaultChecked={contact?.groupIds.includes(g.id)} />
            ))}
          </div>
        </Field>
      )}
      {contact && <Checkbox name="isInvalid" label="Not on WhatsApp" help="Set automatically when WhatsApp can’t deliver to this number. Untick to try again." defaultChecked={contact.isInvalid} />}

      <div className="border-t border-gray-200 pt-4">
        <h3 className="text-sm font-semibold text-gray-950">WhatsApp permission</h3>
        <p className="mt-1 text-sm text-gray-500">Only opted-in contacts receive broadcasts. Keep a note of how they agreed.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Marketing messages" htmlFor={`${id}-consent`} required>
          <Select id={`${id}-consent`} name="consentStatus" value={consent} onChange={(e) => setConsent(e.target.value)}>
            <option value="unknown">No consent yet</option>
            <option value="opted_in">Opted in</option>
            <option value="opted_out">Opted out</option>
          </Select>
        </Field>
        <Field label="How they agreed" htmlFor={`${id}-note`} required={consent === "opted_in"}>
          <Input id={`${id}-note`} name="consentNote" maxLength={500} placeholder="Ticked the box on the order form" defaultValue={contact?.consentNote ?? ""} required={consent === "opted_in"} />
        </Field>
      </div>

      <div className="border-t border-gray-200 pt-4">
        <button type="button" onClick={() => setShowFields((s) => !s)} className="text-start">
          <span className="block text-sm font-semibold text-gray-950">Extra fields</span>
          <span className="mt-1 block text-sm text-gray-500">Used to personalise messages, e.g. city or last product bought.</span>
        </button>
      </div>
      {showFields && (
        <div className="space-y-2">
          {rows.map(([k, v], i) => (
            <div key={i} className="flex gap-2">
              <Input name="fieldKey" placeholder="Field" value={k} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
              <Input name="fieldValue" placeholder="Value" value={v} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
              <button type="button" onClick={() => setRows((r) => r.filter((_, j) => j !== i))} className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-red-600" aria-label="Remove field">
                <XMarkIcon className="size-4" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setRows((r) => [...r, ["", ""]])} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700">
            <PlusIcon className="size-4" /> Add field
          </button>
        </div>
      )}
    </>
  );
}

/** Group picker + consent fields shared by the two import actions. */
export function ImportFields({ groups, withFile }: { groups: { id: number; name: string }[]; withFile: boolean }) {
  const [consent, setConsent] = useState(false);
  const id = withFile ? "csv" : "cust";
  return (
    <>
      {withFile && (
        <Field label="CSV file" htmlFor={`${id}-file`} required>
          <input id={`${id}-file`} name="file" type="file" accept=".csv,text/csv,text/plain" required className="block w-full text-sm text-gray-700 file:me-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-gray-700 hover:file:bg-gray-200" />
        </Field>
      )}
      {groups.length > 0 && (
        <Field label="Add to groups">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {groups.map((g) => (
              <Checkbox key={g.id} name="groupIds" value={g.id} label={g.name} />
            ))}
          </div>
        </Field>
      )}
      <Checkbox name="consent" label="These people agreed to receive WhatsApp messages from us" help="Leave unticked if you are not sure: you can mark them later." checked={consent} onChange={(e) => setConsent(e.target.checked)} />
      {consent && (
        <Field label="How they agreed" htmlFor={`${id}-note`} required>
          <Textarea id={`${id}-note`} name="consentNote" rows={2} maxLength={500} className="min-h-0" placeholder="Signed up at the shop counter for WhatsApp offers" required />
        </Field>
      )}
    </>
  );
}
