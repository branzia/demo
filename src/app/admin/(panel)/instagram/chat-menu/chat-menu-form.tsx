"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowUpTrayIcon, ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/20/solid";
import { TrashIcon } from "@heroicons/react/24/outline";
import { cx } from "@/components/ui";
import { card } from "@/components/admin/social";
import { DmPreview, inputCls, Switch, toastResult } from "@/components/admin/social-client";
import { saveChatMenu } from "@/modules/social/admin-actions";
import type { ChatMenuInput } from "@/modules/social/automation-input";

type Item = ChatMenuInput["items"][number];
const MAX = 13;

export function ChatMenuForm({ initial, products, shop }: { initial: ChatMenuInput; products: { id: number; name: string }[]; shop: string }) {
  const [m, setM] = useState(initial);
  const [open, setOpen] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const setItems = (fn: (i: Item[]) => Item[]) => setM((x) => ({ ...x, items: fn(x.items) }));
  const patch = (i: number, p: Partial<Item>) => setItems((items) => items.map((it, k) => (k === i ? { ...it, ...p } : it)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= m.items.length) return;
    setItems((items) => {
      const out = [...items];
      [out[i], out[j]] = [out[j], out[i]];
      return out;
    });
    setOpen(j);
  };
  const save = (push: boolean) => start(async () => toastResult(await saveChatMenu(m, push)));
  const welcomePreview = m.welcomeMessage.replace(/\{name\}/g, "Priya").replace(/\{(shop_name|shop)\}/g, shop);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs text-gray-400">
            <Link href="/admin/instagram/automations" className="hover:text-gray-600">
              Automations
            </Link>
            <span className="mx-1">/</span> Chat Menu
          </p>
          <h1 className="text-2xl font-extrabold text-gray-900">Chat Menu</h1>
          <p className="mt-1 max-w-xl text-sm text-gray-500">Greet first-time chats and give them buttons for the questions everyone asks. The first 4 buttons also show as Instagram ice breakers before anyone types.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" disabled={pending} onClick={() => save(true)} className="inline-flex items-center gap-2 rounded-2xl border border-black/10 px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            <ArrowUpTrayIcon className="size-4" /> Save &amp; update ice breakers
          </button>
          <button type="button" disabled={pending} onClick={() => save(false)} className="inline-flex items-center gap-2 rounded-2xl bg-gray-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-gray-800 disabled:opacity-60">
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <section className={cx(card, "p-5")}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-gray-900">Welcome message</p>
                <p className="mt-0.5 text-xs text-gray-500">Sent once to someone messaging you for the first time, when no DM auto reply matched. The menu buttons appear under it.</p>
              </div>
              <Switch size="md" on={m.welcomeEnabled} onClick={() => setM((x) => ({ ...x, welcomeEnabled: !x.welcomeEnabled }))} label="Welcome message" />
            </div>
            {m.welcomeEnabled && <textarea rows={3} maxLength={1000} value={m.welcomeMessage} onChange={(e) => setM((x) => ({ ...x, welcomeMessage: e.target.value }))} className={cx(inputCls, "mt-4")} />}
          </section>

          <section className={cx(card, "p-5")}>
            <div className="mb-4">
              <p className="text-sm font-bold text-gray-900">
                Menu buttons{" "}
                <span className="font-normal text-gray-400">
                  {m.items.length}/{MAX}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-gray-500">When a customer taps a button, its reply is sent. &quot;Hand over to me&quot; pauses the bot so your team can take the chat.</p>
            </div>
            <div className="space-y-3">
              {m.items.length === 0 && <p className="rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-xs text-gray-400">No buttons yet.</p>}
              {m.items.map((it, i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-black/6">
                  <div className="flex items-center gap-2 bg-gray-50/60 px-4 py-3">
                    <div className="-my-1 flex flex-col">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="text-gray-300 hover:text-gray-600 disabled:opacity-30" aria-label="Move up">
                        <ChevronUpIcon className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === m.items.length - 1} className="text-gray-300 hover:text-gray-600 disabled:opacity-30" aria-label="Move down">
                        <ChevronDownIcon className="size-3.5" />
                      </button>
                    </div>
                    <button type="button" onClick={() => setOpen(open === i ? null : i)} className="min-w-0 flex-1 text-start">
                      <p className="truncate text-sm font-bold text-gray-900">{it.title || `Button ${i + 1}`}</p>
                      <p className="truncate text-[11px] text-gray-500">
                        {(it.reply || "No reply yet").slice(0, 60)}
                        {i < 4 && (
                          <>
                            {" "}
                            · <span className="text-primary-600">ice breaker</span>
                          </>
                        )}
                        {it.handover && " · hands over to you"}
                      </p>
                    </button>
                    <button type="button" onClick={() => setOpen(open === i ? null : i)} className="shrink-0 p-1 text-gray-400 hover:text-gray-700" aria-label="Expand">
                      <ChevronDownIcon className={cx("size-4 transition-transform", open === i && "rotate-180")} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm("Remove this button?")) return;
                        setItems((items) => items.filter((_, k) => k !== i));
                        setOpen(null);
                      }}
                      className="shrink-0 p-1 text-gray-300 hover:text-red-500"
                      aria-label="Remove button"
                    >
                      <TrashIcon className="size-4" />
                    </button>
                  </div>
                  {(open === i || !it.title) && (
                    <div className="space-y-4 border-t border-black/6 px-4 py-4">
                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-gray-700">
                          Button text <span className="font-normal text-gray-400">(max 20)</span>
                        </p>
                        <input type="text" maxLength={20} value={it.title} onChange={(e) => patch(i, { title: e.target.value })} placeholder="e.g. Price list" className={inputCls} />
                      </div>
                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-gray-700">Reply</p>
                        <textarea rows={3} maxLength={1000} value={it.reply} onChange={(e) => patch(i, { reply: e.target.value })} className={inputCls} />
                      </div>
                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-gray-700">Also send a product card</p>
                        <select value={it.productId ?? ""} onChange={(e) => patch(i, { productId: e.target.value ? Number(e.target.value) : null })} className={inputCls}>
                          <option value="">No product</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-start justify-between gap-4 rounded-xl border border-black/6 p-3.5">
                        <div>
                          <p className="text-sm font-bold text-gray-900">Hand over to me</p>
                          <p className="text-[11px] text-gray-500">Pauses automatic replies for this person so your team can answer.</p>
                        </div>
                        <Switch on={it.handover} onClick={() => patch(i, { handover: !it.handover })} label="Hand over to me" />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {m.items.length < MAX && (
              <button
                type="button"
                onClick={() => {
                  setItems((items) => [...items, { title: "", reply: "", productId: null, handover: false }]);
                  setOpen(m.items.length);
                }}
                className="mt-3 w-full rounded-2xl border-2 border-dashed border-gray-200 py-3 text-center text-sm font-semibold text-gray-500 transition-colors hover:border-primary-300 hover:text-primary-600"
              >
                + Add button
              </button>
            )}
          </section>

          <section className={cx(card, "p-5")}>
            <p className="text-sm font-bold text-gray-900">When you reply yourself</p>
            <p className="mt-0.5 mb-3 text-xs text-gray-500">Replying from the Inbox (or the shop app) pauses automatic replies for that person, so the bot never talks over you.</p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={720}
                value={m.pauseHours}
                onChange={(e) => setM((x) => ({ ...x, pauseHours: Math.max(0, Math.min(720, Number(e.target.value) || 0)) }))}
                className="w-24 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                aria-label="Pause hours"
              />
              <span className="text-xs text-gray-500">hours (0 = never pause)</span>
            </div>
          </section>
        </div>

        <div className="lg:sticky lg:top-20">
          <DmPreview customerText="Hi" replyText={m.welcomeEnabled ? welcomePreview : ""} quickReplies={m.items.map((i) => i.title).filter(Boolean)} />
        </div>
      </div>
    </div>
  );
}
