"use client";

import { useEffect, useRef, useState } from "react";

/** Approve / request-changes buttons for a pending proof. The comment box opens in place. */
export function ProofReply({
  number,
  action,
  startOpen,
  t,
}: {
  number: string;
  action: (form: FormData) => Promise<void>;
  startOpen: boolean;
  t: { approve: string; changes: string; placeholder: string; cancel: string };
}) {
  const [open, setOpen] = useState(startOpen);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <div className="mt-4 flex flex-wrap gap-3">
        <form action={action}>
          <input type="hidden" name="number" value={number} />
          <input type="hidden" name="action" value="approve" />
          <button className="btn btn-primary btn-sm">✓ {t.approve}</button>
        </form>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
          {t.changes}
        </button>
      </div>
    );
  }
  return (
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="number" value={number} />
      <input type="hidden" name="action" value="changes" />
      <textarea ref={box} name="comment" rows={3} required maxLength={2000} className="input" placeholder={t.placeholder} />
      <div className="flex gap-3">
        <button className="btn btn-primary btn-sm">{t.changes}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
