"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { XMarkIcon } from "@heroicons/react/20/solid";
import { CalculatorIcon, ChatBubbleLeftEllipsisIcon, DevicePhoneMobileIcon, MegaphoneIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import type { FormState } from "@/modules/team/schemas";
import { audienceSummary, saveCampaign, searchContacts } from "@/modules/whatsapp/admin-actions";
import { categoryLabel } from "@/modules/whatsapp/labels";
import { mediaKind, preview, slots, type Variables } from "@/modules/whatsapp/render";
import { Alert, Button, ButtonLink, Card, Field, Input, Select, cx } from "@/components/ui";
import { AudienceSummary, MessagePreview, type SummaryData } from "@/components/admin/whatsapp";

type Template = { id: number; name: string; language: string; category: string; components: unknown; parameterFormat: string };
type VarState = Record<string, { source: "text" | "field"; field: string; text: string; fallback: string }>;

export type CampaignInitial = {
  id: number | null;
  name: string;
  templateId: number | null;
  variables: Variables;
  groupIds: number[];
  contacts: { id: number; label: string }[];
  headerMediaPath: string | null;
};

function toState(vars: Variables): VarState {
  const out: VarState = {};
  for (const [k, v] of Object.entries(vars)) {
    const field = v.source === "field";
    out[k] = { source: field ? "field" : "text", field: field ? String(v.value ?? "first_name") : "first_name", text: field ? "" : String(v.value ?? ""), fallback: String(v.fallback ?? "") };
  }
  return out;
}

function toVariables(state: VarState): Variables {
  return Object.fromEntries(
    Object.entries(state).map(([k, v]) => [k, v.source === "field" ? { source: "field" as const, value: v.field, ...(v.fallback && { fallback: v.fallback }) } : { source: "text" as const, value: v.text }]),
  );
}

export function CampaignForm({
  initial,
  templates,
  groups,
  fieldOptions,
  initialSummary,
}: {
  initial: CampaignInitial;
  templates: Template[];
  groups: { id: number; name: string; count: number }[];
  fieldOptions: Record<string, string>;
  initialSummary: SummaryData;
}) {
  const [name, setName] = useState(initial.name);
  const [templateId, setTemplateId] = useState<number | null>(initial.templateId);
  const [vars, setVars] = useState<VarState>(() => toState(initial.variables));
  const [groupIds, setGroupIds] = useState<number[]>(initial.groupIds);
  const [contacts, setContacts] = useState(initial.contacts);
  const [mediaPreview, setMediaPreview] = useState<string | null>(initial.headerMediaPath);
  const [removeMedia, setRemoveMedia] = useState(false);
  const [summary, setSummary] = useState(initialSummary);
  const [, startSummary] = useTransition();
  const [state, action, pending] = useActionState<FormState, FormData>(saveCampaign.bind(null, initial.id), undefined);

  const template = templates.find((t) => t.id === templateId) ?? null;
  const templateSlots = useMemo(() => (template ? slots(template).filter((s) => s.key !== "header.media") : []), [template]);
  const kind = mediaKind(template);
  const firstBody = templateSlots.find((s) => s.key.startsWith("body."))?.key;

  // a slot with no saved setting: the first body variable defaults to the first name, the rest to text
  const varOf = (key: string) => vars[key] ?? { source: key === firstBody ? ("field" as const) : ("text" as const), field: "first_name", text: "", fallback: "" };
  const setVar = (key: string, patch: Partial<VarState[string]>) => setVars((v) => ({ ...v, [key]: { ...varOf(key), ...patch } }));
  const effective: VarState = Object.fromEntries(templateSlots.map((s) => [s.key, varOf(s.key)]));
  const variables = toVariables(effective);

  // refresh "Audience & cost" when the audience or template changes
  const contactIds = contacts.map((c) => c.id);
  const key = `${templateId}|${groupIds.join(",")}|${contactIds.join(",")}`;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => startSummary(async () => setSummary(await audienceSummary(groupIds, contactIds, templateId, initial.id))), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const e = state?.errors ?? {};
  const payload = JSON.stringify({ name, templateId, variables, groupIds, contactIds, removeMedia });

  return (
    <form action={action} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <input type="hidden" name="payload" value={payload} />
      <div className="space-y-6 lg:col-span-2">
        {state?.error && <Alert>{state.error}</Alert>}
        <Card title="Broadcast" icon={MegaphoneIcon}>
          <Field label="Name" htmlFor="c-name" required error={e.name}>
            <Input id="c-name" value={name} maxLength={120} onChange={(ev) => setName(ev.target.value)} placeholder="Diwali offer: 20% off" required />
          </Field>
        </Card>

        <Card title="Message" description="Pick an approved template, then fill in its blanks." icon={ChatBubbleLeftEllipsisIcon}>
          <div className="space-y-6">
            <Field label="Template" htmlFor="c-template" required error={e.templateId} help="Marketing, utility and authentication templates are priced differently.">
              <Select
                id="c-template"
                value={templateId ?? ""}
                onChange={(ev) => {
                  setTemplateId(ev.target.value ? Number(ev.target.value) : null);
                  setVars({});
                }}
                required
              >
                <option value="">Select an option</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.language}) · {categoryLabel(t.category)}
                  </option>
                ))}
              </Select>
            </Field>
            {templates.length === 0 && <p className="text-sm text-amber-700">No approved templates yet. Create one in WhatsApp Manager, then press “Sync templates” on the Templates page.</p>}

            {templateSlots.map((slot) => {
              const v = varOf(slot.key);
              return (
                <div key={slot.key} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field label={slot.label} htmlFor={`v-${slot.key}`} required>
                    <Select id={`v-${slot.key}`} value={v.source} onChange={(ev) => setVar(slot.key, { source: ev.target.value as "text" | "field" })}>
                      <option value="field">Contact detail</option>
                      <option value="text">Same text for everyone</option>
                    </Select>
                  </Field>
                  {v.source === "field" ? (
                    <>
                      <Field label="Detail" htmlFor={`vf-${slot.key}`} required>
                        <Select id={`vf-${slot.key}`} value={v.field} onChange={(ev) => setVar(slot.key, { field: ev.target.value })}>
                          {Object.entries(fieldOptions).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="If empty, use" htmlFor={`vb-${slot.key}`}>
                        <Input id={`vb-${slot.key}`} value={v.fallback} maxLength={100} placeholder="friend" onChange={(ev) => setVar(slot.key, { fallback: ev.target.value })} />
                      </Field>
                    </>
                  ) : (
                    <Field label="Text" htmlFor={`vt-${slot.key}`} required className="sm:col-span-2">
                      <Input
                        id={`vt-${slot.key}`}
                        value={v.text}
                        maxLength={slot.key.startsWith("button.") ? 100 : 500}
                        placeholder={slot.example ? `e.g. ${slot.example}` : undefined}
                        onChange={(ev) => setVar(slot.key, { text: ev.target.value })}
                        required
                      />
                    </Field>
                  )}
                </div>
              );
            })}

            {kind && (
              <Field label="Header file" htmlFor="c-file" required error={e.headerFile} help="This template starts with a picture, video or PDF: upload it here.">
                <input
                  id="c-file"
                  name="headerFile"
                  type="file"
                  accept={kind === "video" ? "video/mp4,video/3gpp" : kind === "document" ? "application/pdf" : "image/jpeg,image/png"}
                  onChange={(ev) => {
                    const f = ev.target.files?.[0];
                    setMediaPreview(f && kind === "image" ? URL.createObjectURL(f) : mediaPreview);
                    setRemoveMedia(false);
                  }}
                  className="block w-full text-sm text-gray-700 file:me-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-gray-700 hover:file:bg-gray-200"
                />
                {initial.headerMediaPath && !removeMedia && (
                  <p className="text-xs text-gray-500">
                    A file is already attached.{" "}
                    <button
                      type="button"
                      className="font-semibold text-red-600"
                      onClick={() => {
                        setRemoveMedia(true);
                        setMediaPreview(null);
                      }}
                    >
                      Remove
                    </button>
                  </p>
                )}
              </Field>
            )}
          </div>
        </Card>

        <Card title="Audience" description="Only contacts who agreed to WhatsApp messages will get it." icon={UserGroupIcon}>
          <div className="space-y-6">
            <Field label="Groups">
              {groups.length ? (
                <div className="flex flex-wrap gap-2">
                  {groups.map((g) => {
                    const on = groupIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGroupIds((l) => (on ? l.filter((x) => x !== g.id) : [...l, g.id]))}
                        className={cx("rounded-lg px-3 py-1.5 text-sm font-medium ring-1 transition", on ? "bg-primary-50 text-primary-700 ring-primary-600/30" : "bg-white text-gray-700 ring-gray-950/10 hover:bg-gray-50")}
                        aria-pressed={on}
                      >
                        {g.name} <span className="text-gray-400">({g.count})</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-gray-500">No groups yet. Create them on the Groups page.</p>
              )}
            </Field>
            <ContactPicker value={contacts} onChange={setContacts} />
          </div>
        </Card>

        <div className="flex gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : initial.id ? "Save changes" : "Save draft"}
          </Button>
          <ButtonLink href={initial.id ? `/admin/whatsapp/broadcasts/${initial.id}` : "/admin/whatsapp/broadcasts"} variant="secondary">
            Cancel
          </ButtonLink>
        </div>
      </div>

      <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
        <Card title="Preview" icon={DevicePhoneMobileIcon}>
          <MessagePreview preview={template ? preview(template, variables) : null} mediaUrl={kind === "image" ? mediaPreview : null} />
        </Card>
        <Card title="Audience & cost" icon={CalculatorIcon}>
          <AudienceSummary summary={summary} />
        </Card>
      </div>
    </form>
  );
}

/** Search contacts by name or number and pick several. */
function ContactPicker({ value, onChange }: { value: { id: number; label: string }[]; onChange: (v: { id: number; label: string }[]) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: number; label: string }[]>([]);
  const [, start] = useTransition();
  useEffect(() => {
    const t = setTimeout(() => start(async () => setResults(q.trim() ? await searchContacts(q) : [])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Field label="Individual contacts" htmlFor="c-contacts" help="Search by name or number.">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1 rounded-md bg-gray-100 py-1 ps-2 pe-1 text-xs font-medium text-gray-700">
              {c.label}
              <button type="button" onClick={() => onChange(value.filter((x) => x.id !== c.id))} className="rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700" aria-label={`Remove ${c.label}`}>
                <XMarkIcon className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Input id="c-contacts" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Start typing to search…" autoComplete="off" />
        {results.length > 0 && (
          <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg bg-white py-1 shadow-lg ring-1 ring-gray-950/5">
            {results
              .filter((r) => !value.some((v) => v.id === r.id))
              .map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange([...value, r]);
                      setQ("");
                      setResults([]);
                    }}
                    className="block w-full px-3 py-2 text-start text-sm text-gray-700 hover:bg-gray-50"
                  >
                    {r.label}
                  </button>
                </li>
              ))}
          </ul>
        )}
      </div>
    </Field>
  );
}
