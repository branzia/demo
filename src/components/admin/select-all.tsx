"use client";

/** Header checkbox that ticks every row checkbox joined to the bulk-action form. */
export function SelectAll({ formId }: { formId: string }) {
  return (
    <input
      type="checkbox"
      aria-label="Select all"
      className="size-4 cursor-pointer rounded border-gray-300 accent-primary-600"
      onChange={(e) => document.querySelectorAll<HTMLInputElement>(`input[form="${formId}"][type="checkbox"]`).forEach((c) => (c.checked = e.target.checked))}
    />
  );
}

export function RowCheckbox({ formId, name = "ids", value }: { formId: string; name?: string; value: number | string }) {
  return <input type="checkbox" form={formId} name={name} value={value} aria-label="Select row" className="size-4 cursor-pointer rounded border-gray-300 accent-primary-600" />;
}
