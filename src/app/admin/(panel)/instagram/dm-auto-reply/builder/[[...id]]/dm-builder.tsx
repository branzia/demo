"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeftIcon } from "@heroicons/react/20/solid";
import { cx } from "@/components/ui";
import { ChoiceCard, DmPreview, inputCls, KeywordInput, PlaceholderTip, Switch, toastResult } from "@/components/admin/social-client";
import { saveDmAutomation } from "@/modules/social/admin-actions";
import { dmBlockers, previewFill, type DmAutomationInput } from "@/modules/social/automation-input";
import { StatusPill } from "@/components/admin/social";

type Product = { id: number; name: string; image: string | null; price: string | null };

const QUICK_KEYWORDS = ["price", "rate", "location", "address", "timing", "delivery", "order", "size", "available", "offer"];
const STEPS = [
  { key: "trigger", label: "Trigger", sub: "Who fires this" },
  { key: "message", label: "Message", sub: "What gets sent" },
  { key: "advanced", label: "Advanced", sub: "Extra config" },
] as const;
type Step = (typeof STEPS)[number]["key"];

export function DmBuilder({
  initial,
  status,
  otherAnyExists,
  products,
  vars,
}: {
  initial: DmAutomationInput;
  status: string | null;
  otherAnyExists: boolean;
  products: Product[];
  vars: { shop: string; phone: string; website: string };
}) {
  const [d, setD] = useState(initial);
  const [step, setStep] = useState<Step>("trigger");
  const [pending, start] = useTransition();
  const set = (p: Partial<DmAutomationInput>) => setD((x) => ({ ...x, ...p }));
  const editing = d.automationId !== null;
  const blockers = dmBlockers(d, otherAnyExists);
  const ready = blockers.length === 0;
  const product = d.productId ? products.find((p) => p.id === d.productId) : null;
  const triggerReady = d.triggerMode === "any" || d.keywords.length > 0;
  const kw = d.triggerMode === "any" ? "" : (d.keywords[0] ?? "");

  const save = (goLive: boolean) =>
    start(async () => {
      const r = await saveDmAutomation(d, goLive);
      toastResult(r); // success redirects to the list
    });

  return (
    <div className="-mt-2">
      <Link href="/admin/instagram/dm-auto-reply" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 transition-colors hover:text-gray-800">
        <ChevronLeftIcon className="size-4" /> Back
      </Link>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-black/6 bg-white/80 shadow-sm backdrop-blur-xl lg:h-[min(82vh,880px)]">
          <div className="shrink-0 border-b border-black/6 px-6 pt-5">
            <div className="mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900">{editing ? "Edit Auto-Reply" : "Create Auto-Reply"}</h2>
                {status && <StatusPill status={status} />}
              </div>
              <p className="mt-0.5 text-xs text-gray-400">
                {d.triggerMode === "any" ? "Any message" : `${d.keywords.length} ${d.keywords.length === 1 ? "keyword" : "keywords"}`} · DM auto-reply
              </p>
            </div>
            <div className="-mb-px flex items-center gap-1 overflow-x-auto">
              {STEPS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStep(t.key)}
                  className={cx("shrink-0 rounded-t-xl border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors", step === t.key ? "border-primary-600 bg-gray-50 text-gray-900" : "border-transparent text-gray-400 hover:text-gray-600")}
                >
                  {t.label}
                  <span className={cx("block text-[10px] font-normal", step === t.key ? "text-gray-500" : "text-gray-300")}>{t.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6">
            {step === "trigger" && (
              <>
                <p className="mb-1 text-[11px] font-bold tracking-wide text-primary-600 uppercase">Reply Trigger</p>
                <h3 className="mb-1 text-xl font-bold text-gray-900">Reply Trigger</h3>
                <p className="mb-5 text-sm text-gray-500">Choose which incoming DMs fire this reply.</p>

                <label className="mb-1.5 block text-xs font-bold text-gray-500" htmlFor="dm-name">
                  Automation name
                </label>
                <input id="dm-name" type="text" value={d.name} maxLength={191} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Price enquiry" className={cx(inputCls, "mb-6")} />

                <p className="mb-2 text-xs font-bold text-gray-500">When someone DMs you with</p>
                <div className="mb-6 space-y-3">
                  <ChoiceCard on={d.triggerMode === "keywords"} onClick={() => set({ triggerMode: "keywords" })} title="Specific keywords" text="Fires only when the DM contains one of your keywords." />
                  <ChoiceCard
                    on={d.triggerMode === "any"}
                    onClick={() => set({ triggerMode: "any" })}
                    title="Any message"
                    text="The fallback: answers when nothing else matched (at most once every 6 hours per person). Only one can exist."
                  />
                </div>

                {d.triggerMode === "keywords" && (
                  <div className="rounded-2xl border border-black/6 p-4">
                    <KeywordInput value={d.keywords} onChange={(keywords) => set({ keywords })} suggestions={QUICK_KEYWORDS} placeholder="Type a keyword and press Enter" />
                    <p className="mt-1.5 text-[11px] text-gray-400">Use commas or press Enter to add keywords. Mixed-language and transliterated words work too.</p>
                  </div>
                )}
              </>
            )}

            {step === "message" && (
              <>
                <p className="mb-1 text-[11px] font-bold tracking-wide text-primary-600 uppercase">Message</p>
                <h3 className="mb-1 text-xl font-bold text-gray-900">Your reply</h3>
                <p className="mb-5 text-sm text-gray-500">Sent as a DM straight away. Attach a product to add a card with its price and an Order button.</p>
                <label className="mb-1.5 block text-xs font-bold text-gray-500" htmlFor="dm-message">
                  Automatic reply
                </label>
                <textarea id="dm-message" rows={6} maxLength={1000} value={d.message} onChange={(e) => set({ message: e.target.value })} placeholder="Hi {name}! 🙏 …" className={inputCls} />
                <PlaceholderTip noKeyword={d.triggerMode === "any"} />
                <label className="mt-6 mb-1.5 block text-xs font-bold text-gray-500" htmlFor="dm-product">
                  Product card <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <select id="dm-product" value={d.productId ?? ""} onChange={(e) => set({ productId: e.target.value ? Number(e.target.value) : null })} className={inputCls}>
                  <option value="">No product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </>
            )}

            {step === "advanced" && (
              <>
                <p className="mb-1 text-[11px] font-bold tracking-wide text-primary-600 uppercase">Advanced</p>
                <h3 className="mb-5 text-xl font-bold text-gray-900">Settings</h3>
                <div className="space-y-4">
                  <Row title="Send once per user" text="Each person gets this reply only the first time.">
                    <Switch size="md" on={d.oncePerUser} onClick={() => set({ oncePerUser: !d.oncePerUser })} label="Send once per user" />
                  </Row>
                  <Row title="Add to Quote requests" text="Creates a lead in the store admin (once a day per person).">
                    <Switch size="md" on={d.createQuote} onClick={() => set({ createQuote: !d.createQuote })} label="Add to Quote requests" />
                  </Row>
                  <div className="rounded-2xl border border-black/6 p-4">
                    <p className="mb-2 text-sm font-bold text-gray-900">Channels</p>
                    <div className="inline-flex rounded-xl bg-gray-100 p-1">
                      {(
                        [
                          ["both", "Instagram + Facebook"],
                          ["instagram", "Instagram"],
                          ["facebook", "Facebook"],
                        ] as const
                      ).map(([k, label]) => (
                        <button key={k} type="button" onClick={() => set({ channel: k })} className={cx("rounded-lg px-3 py-1.5 text-xs font-semibold transition", d.channel === k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800")}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-black/6 p-4">
                    <p className="text-sm font-bold text-gray-900">When you reply yourself</p>
                    <p className="mt-0.5 text-xs text-gray-500">Replying from the Inbox pauses automatic replies for that person. Set how long in Chat Menu.</p>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between border-t border-black/6 px-6 py-4">
            {step !== "trigger" ? (
              <button type="button" onClick={() => setStep(step === "advanced" ? "message" : "trigger")} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
                <ChevronLeftIcon className="size-4" /> Back
              </button>
            ) : (
              <span />
            )}
            {step === "trigger" ? (
              <button
                type="button"
                disabled={!triggerReady}
                onClick={() => setStep("message")}
                className={cx("rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors", triggerReady ? "bg-gray-900 text-white hover:bg-gray-800" : "cursor-not-allowed bg-gray-100 text-gray-400")}
              >
                Next
              </button>
            ) : step === "message" ? (
              <button type="button" onClick={() => setStep("advanced")} className="rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-800">
                Next
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" disabled={pending} onClick={() => save(false)} className="rounded-xl border border-black/10 px-5 py-2.5 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-60">
                  {status === "active" ? "Save" : "Save Draft"}
                </button>
                <button
                  type="button"
                  disabled={!ready || pending}
                  onClick={() => save(true)}
                  className={cx("rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors", ready ? "bg-gray-900 text-white hover:bg-gray-800" : "cursor-not-allowed bg-gray-100 text-gray-400")}
                >
                  {pending ? "Saving…" : editing ? "Save & Go Live" : "Go Live"}
                </button>
              </div>
            )}
          </div>
          {step === "advanced" && !ready && (
            <div className="-mt-2 shrink-0 px-6 pb-4">
              <p className="text-[11px] text-amber-600">Go Live is disabled: {blockers.join(" ")}</p>
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-20">
          <DmPreview
            customerText={d.triggerMode === "any" ? "Hi, I have a question" : `Hi, ${d.keywords[0] ?? "price"}?`}
            replyText={previewFill(d.message, { ...vars, keyword: kw })}
            product={product ? { name: product.name, image: product.image, price: product.price } : null}
          />
        </div>
      </div>
    </div>
  );
}

function Row({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-black/6 p-4">
      <div>
        <p className="text-sm font-bold text-gray-900">{title}</p>
        <p className="mt-0.5 text-xs text-gray-500">{text}</p>
      </div>
      {children}
    </div>
  );
}
