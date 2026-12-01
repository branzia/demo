"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { ArrowPathIcon, CheckIcon, QrCodeIcon } from "@heroicons/react/20/solid";
import { newPairingCode, savePhoneAlerts } from "@/modules/mobile/admin-actions";
import type { FormState } from "@/modules/team/schemas";
import { showToast } from "@/components/admin/action-modal";
import { Checkbox, cx } from "@/components/ui";

/** "Show QR code" → a one-time sign-in QR with a 2-minute countdown and "New code". */
export function PairingPanel() {
  const [qr, setQr] = useState<{ svg: string; expiresAt: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(0);
  const [pending, start] = useTransition();

  const generate = () => start(async () => setQr(await newPairingCode()));

  useEffect(() => {
    if (!qr) return;
    const expiry = new Date(qr.expiresAt).getTime();
    const tick = () => setLeft(Math.max(0, Math.round((expiry - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [qr]);

  if (!open) {
    return (
      <div className="p-5">
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            generate();
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-gray-700 ring-1 ring-gray-950/10 transition-colors hover:bg-gray-50"
        >
          <QrCodeIcon className="size-4" /> Show QR code
        </button>
      </div>
    );
  }

  return (
    <div className="mt-5 border-t border-gray-950/5 bg-gray-50/70 px-5 py-6 text-center">
      <div className="inline-flex rounded-2xl bg-white p-3 shadow-sm ring-1 ring-gray-950/5">
        {qr ? (
          <div
            className={cx("size-[200px] transition-opacity [&_svg]:size-full", (left === 0 || pending) && "opacity-25")}
            dangerouslySetInnerHTML={{ __html: qr.svg }}
            aria-label="Sign-in QR code"
            role="img"
          />
        ) : (
          <div className="size-[200px] animate-pulse rounded-lg bg-gray-100" />
        )}
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Open the app → <span className="font-semibold">Scan QR to sign in</span>
      </p>
      <p className="mt-1 text-[11px] text-gray-400 tabular-nums">
        {qr ? (left > 0 ? `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Expired. Click “New code”") : " "}
      </p>
      <div className="mt-4 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={generate}
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-950/10 hover:bg-gray-50 disabled:opacity-50"
        >
          <ArrowPathIcon className={cx("size-3.5", pending && "animate-spin")} /> New code
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-700">
          Hide
        </button>
      </div>
    </div>
  );
}

const ALERTS = [
  ["notify_new_order", "New orders"],
  ["notify_new_quote", "New quote requests"],
  ["notify_new_message", "New Instagram / Facebook messages"],
] as const;

/** Which push notifications the app sends (the same switches as Settings → Emails → Phone alerts). */
export function AlertsForm({ values, canEdit }: { values: Record<(typeof ALERTS)[number][0], boolean>; canEdit: boolean }) {
  const [, run, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const result = await savePhoneAlerts(prev, form);
    if (result?.ok) showToast(result.ok);
    if (result?.error) showToast(result.error, "danger");
    return result;
  }, undefined);

  return (
    <form action={run} className="space-y-3 px-5 py-4">
      {ALERTS.map(([key, label]) => (
        <Checkbox key={key} name={key} label={label} defaultChecked={values[key]} disabled={!canEdit} />
      ))}
      {canEdit && (
        <button
          type="submit"
          disabled={pending}
          className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-60"
        >
          <CheckIcon className="size-4" /> Save
        </button>
      )}
    </form>
  );
}
