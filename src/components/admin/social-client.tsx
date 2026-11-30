"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { XMarkIcon } from "@heroicons/react/20/solid";
import type { FormState } from "@/modules/team/schemas";
import { cx } from "@/components/ui";
import { showToast } from "./action-modal";

/** Client building blocks for the Instagram & Facebook pages. */

/** Show a Server Action's result as a toast. */
export function toastResult(r: FormState) {
  if (r?.error) showToast(r.error, "danger");
  else if (r?.ok) showToast(r.ok);
}

/** The pill on/off switch used all over the original automation screens. */
export function Switch({ on, onClick, size = "sm", label, disabled }: { on: boolean; onClick?: () => void; size?: "sm" | "md"; label?: string; disabled?: boolean }) {
  const md = size === "md";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx("relative shrink-0 rounded-full transition-colors disabled:opacity-50", md ? "h-6 w-11" : "h-5 w-9", on ? "bg-primary-600" : "bg-gray-200")}
    >
      <span className={cx("absolute start-0.5 top-0.5 rounded-full bg-white shadow transition-transform", md ? "size-5" : "size-4", on && (md ? "translate-x-5" : "translate-x-4"))} />
    </button>
  );
}

/**
 * A button that runs a (bound) Server Action, optionally after a confirm(), then toasts the
 * result. Pages are revalidated by the action itself.
 */
export function ActButton({
  action,
  confirm,
  className,
  children,
  title,
  pendingText,
}: {
  action: () => Promise<FormState>;
  confirm?: string;
  className?: string;
  children: ReactNode;
  title?: string;
  pendingText?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      title={title}
      disabled={pending}
      className={cx("disabled:opacity-60", className)}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => toastResult(await action()));
      }}
    >
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/** Keyword chips with a "type and press Enter" box and quick-add suggestions. */
export function KeywordInput({
  value,
  onChange,
  suggestions = [],
  placeholder = "Type a keyword and press Enter…",
  inputClassName,
  chipTone = "primary",
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  inputClassName?: string;
  chipTone?: "primary" | "gray";
}) {
  const [draft, setDraft] = useState("");
  const add = (words: string[]) => {
    const next = [...value];
    for (const raw of words) {
      const w = raw.trim().toLowerCase();
      if (w && w.length <= 50 && !next.includes(w)) next.push(w);
    }
    onChange(next);
  };
  return (
    <div>
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(draft.split(/[,\n]+/));
            setDraft("");
          }
        }}
        onBlur={() => {
          if (draft.trim()) {
            add(draft.split(/[,\n]+/));
            setDraft("");
          }
        }}
        placeholder={placeholder}
        className={cx(inputCls, "mb-2", inputClassName)}
      />
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {value.map((k, i) => (
            <span
              key={k}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full py-1 ps-3 pe-2 text-xs font-semibold",
                chipTone === "primary" ? "bg-primary-50 text-primary-700" : "bg-gray-100 text-gray-700",
              )}
            >
              {k}
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="hover:text-primary-900" aria-label={`Remove ${k}`}>
                <XMarkIcon className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions
            .filter((s) => !value.includes(s))
            .map((s) => (
              <button key={s} type="button" onClick={() => add([s])} className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-200">
                + {s}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

export const inputCls =
  "w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500";

/** {name}, {shop_name}… hint under a reply box. */
export function PlaceholderTip({ noKeyword }: { noKeyword?: boolean }) {
  const code = (t: string) => <code className="rounded bg-gray-100 px-1 py-0.5 font-mono text-gray-600">{t}</code>;
  return (
    <p className="mt-1.5 text-[11px] text-gray-400">
      Tip: use {code("{name}")}, {code("{shop_name}")}, {code("{phone}")}, {code("{website}")}
      {!noKeyword && <> and {code("{keyword}")}</>} — replaced with the customer&apos;s first name, shop name, phone, website{noKeyword ? "" : " and the keyword that triggered the reply"}.
    </p>
  );
}

/** Radio-card choice used by the builders. */
export function ChoiceCard({ on, onClick, title, text, disabled, aside }: { on: boolean; onClick: () => void; title: string; text: string; disabled?: boolean; aside?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "flex w-full items-start gap-4 rounded-2xl border-2 p-4 text-start transition-colors",
        on ? "border-primary-500 bg-primary-50/60" : "border-black/6 hover:border-primary-300",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span className={cx("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-primary-600 bg-primary-600" : "border-gray-300")}>
        {on && (
          <svg className="size-3 text-white" fill="none" stroke="currentColor" strokeWidth={3.5} viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-gray-900">{title}</span>
        <span className="mt-0.5 block text-xs text-gray-500">{text}</span>
      </span>
      {aside}
    </button>
  );
}

/** DM live preview card: the customer's message, the reply, an optional product card and quick replies. */
export function DmPreview({
  customerText,
  replyText,
  product,
  quickReplies = [],
}: {
  customerText: string;
  replyText: string;
  product?: { name: string; image?: string | null; price?: string | null } | null;
  quickReplies?: string[];
}) {
  return (
    <div className="rounded-2xl border border-black/6 bg-white/80 p-4 shadow-sm backdrop-blur-xl">
      <p className="mb-3 text-[11px] font-bold tracking-wide text-gray-500 uppercase">Live preview</p>
      <div className="flex min-h-80 flex-col justify-end space-y-2.5 rounded-2xl border border-black/6 bg-white p-3">
        <div className="flex justify-start">
          <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-gray-100 px-3 py-2 text-xs text-gray-700">{customerText}</div>
        </div>
        {replyText.trim() && (
          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary-600 px-3 py-2 text-xs whitespace-pre-line text-white">{replyText}</div>
          </div>
        )}
        {product && (
          <div className="flex justify-end">
            <div className="w-[75%] overflow-hidden rounded-2xl border border-black/10 bg-white text-xs shadow-sm">
              {product.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image} alt="" className="h-24 w-full object-cover" />
              )}
              <div className="px-3 py-2">
                <p className="font-semibold text-gray-900">{product.name}</p>
                <p className="text-gray-500">{product.price ?? "Price on request"}</p>
              </div>
              <div className="border-t border-black/6 py-1.5 text-center font-semibold text-primary-600">{product.price ? "Order now" : "Get a quote"}</div>
            </div>
          </div>
        )}
        {quickReplies.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5">
            {quickReplies.map((q, i) => (
              <span key={`${q}-${i}`} className="rounded-full border border-primary-200 px-2.5 py-1 text-[11px] font-semibold text-primary-700">
                {q}
              </span>
            ))}
          </div>
        )}
        {!replyText.trim() && !product && <p className="pb-10 text-center text-[11px] text-gray-400">Write a reply on the left to preview it here.</p>}
      </div>
    </div>
  );
}

/** A select that navigates with one query param changed (filters on server pages). */
export function NavSelect({ name, value, options, base, className }: { name: string; value: string; options: { value: string; label: string }[]; base: Record<string, string | undefined>; className?: string }) {
  const router = useRouter();
  return (
    <select
      value={value}
      onChange={(e) => {
        const q = new URLSearchParams(Object.entries({ ...base, [name]: e.target.value }).filter(([, v]) => v) as [string, string][]);
        router.push(`?${q.toString()}`);
      }}
      className={cx("rounded-xl border border-black/10 bg-white py-2 ps-3 pe-8 text-sm text-gray-700 focus:border-primary-500 focus:ring-primary-500", className)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** A search box that updates ?q= after a short pause. */
export function SearchBox({ value, base, placeholder, className, param = "q" }: { value: string; base: Record<string, string | undefined>; placeholder: string; className?: string; param?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(value);
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout>>();
  return (
    <div className={cx("relative", className)}>
      <svg className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
        <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.08 3.08a.75.75 0 1 1-1.06 1.06l-3.08-3.08A7 7 0 0 1 2 9Z" clipRule="evenodd" />
      </svg>
      <input
        type="search"
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          const v = e.target.value;
          setQ(v);
          if (timer) clearTimeout(timer);
          setTimer(
            setTimeout(() => {
              const p = new URLSearchParams(Object.entries({ ...base, [param]: v.trim() || undefined, page: undefined }).filter(([, x]) => x) as [string, string][]);
              router.replace(`?${p.toString()}`);
            }, 400),
          );
        }}
        className="w-full rounded-xl border border-black/10 bg-white py-2 ps-9 pe-3 text-sm text-gray-700 focus:border-primary-500 focus:ring-primary-500"
      />
    </div>
  );
}
