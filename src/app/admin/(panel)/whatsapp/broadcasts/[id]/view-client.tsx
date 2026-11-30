"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Checkbox, Field, Input } from "@/components/ui";
import { showToast } from "@/components/admin/action-modal";

/** Re-render every few seconds while a broadcast is sending or scheduled. */
export function AutoRefresh({ seconds = 5 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

/** "Send now / Schedule for later" + date and the consent checkbox inside the Send modal. */
export function WhenFields({ defaultLater, defaultAt }: { defaultLater: boolean; defaultAt: string }) {
  const [later, setLater] = useState(defaultLater);
  return (
    <>
      <div className="flex gap-6">
        {(
          [
            ["now", "Send now"],
            ["later", "Schedule for later"],
          ] as const
        ).map(([v, label]) => (
          <label key={v} className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-950">
            <input type="radio" name="when" value={v} checked={later === (v === "later")} onChange={() => setLater(v === "later")} className="size-4 accent-primary-600" />
            {label}
          </label>
        ))}
      </div>
      {later && (
        <Field label="Send at" htmlFor="l-at" required>
          <Input id="l-at" type="datetime-local" name="scheduledAt" defaultValue={defaultAt} required />
        </Field>
      )}
      <Checkbox name="confirm" label="Everyone in this audience agreed to receive WhatsApp messages from us" required />
    </>
  );
}

/** "Draft saved" toast after the form redirects here with ?saved=1. */
export function SavedToast({ show }: { show: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!show) return;
    showToast("Draft saved: review and send it from here");
    router.replace(window.location.pathname, { scroll: false });
  }, [show, router]);
  return null;
}
