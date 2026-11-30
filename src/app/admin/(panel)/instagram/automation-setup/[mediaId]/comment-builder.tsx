"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDownIcon, ChevronLeftIcon, ChevronUpIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { Squares2X2Icon, TrashIcon } from "@heroicons/react/24/outline";
import { cx } from "@/components/ui";
import { StatusPill } from "@/components/admin/social";
import { ChoiceCard, inputCls, KeywordInput, PlaceholderTip, Switch, toastResult } from "@/components/admin/social-client";
import { saveCommentAutomation } from "@/modules/social/admin-actions";
import { commentBlockers, previewFill, type RuleInput } from "@/modules/social/automation-input";

export type ScopeState = { automationId: number | null; status: string | null; oncePerUser: boolean; rules: RuleInput[]; fallback: RuleInput | null };
type Product = { id: number; name: string; price: string | null; url: string };
type Scope = "specific_media" | "all_media";
type Rule = RuleInput & { key: string };

const QUICK_KEYWORDS = ["price", "rate", "cost", "available", "details", "order", "link", "size", "colour", "interested"];
const STEPS = [
  { key: "setup", label: "Setup", sub: "Pick the post" },
  { key: "rules", label: "Rules", sub: "What to reply" },
  { key: "advanced", label: "Advanced", sub: "Extra config" },
] as const;
type Step = (typeof STEPS)[number]["key"];

let seq = 0;
const key = () => `r${++seq}`;
const withKey = (r: RuleInput): Rule => ({ ...r, key: key() });

function blankRule(name = "", keywords: string[] = []): Rule {
  return {
    key: key(),
    id: null,
    name,
    keywords,
    publicReplyEnabled: true,
    publicReplies: ["Thanks {name}! We have sent you the details in DM 📩"],
    dmEnabled: true,
    dmMessage: "",
    productId: null,
    createQuote: false,
    enabled: true,
  };
}

function load(s: ScopeState | null) {
  return {
    automationId: s?.automationId ?? null,
    status: s?.status ?? null,
    oncePerUser: s?.oncePerUser ?? false,
    rules: s ? s.rules.map(withKey) : [blankRule("Price", ["price", "rate", "cost"])],
    fallback: s?.fallback ? withKey(s.fallback) : null,
  };
}

export function CommentBuilder({
  returnUrl,
  media,
  initialScope,
  specific,
  allMedia,
  products,
  account,
  vars,
}: {
  returnUrl: string;
  media: { id: number; thumb: string | null; caption: string } | null;
  initialScope: Scope;
  specific: ScopeState | null;
  allMedia: ScopeState | null;
  products: Product[];
  account: { username: string; avatar: string | null };
  vars: { shop: string; phone: string; website: string };
}) {
  const [saved, setSaved] = useState<Record<Scope, ScopeState | null>>({ specific_media: specific, all_media: allMedia });
  const [scope, setScope] = useState<Scope>(initialScope);
  const [step, setStep] = useState<Step>("setup");
  const [state, setState] = useState(() => load(initialScope === "specific_media" ? specific : allMedia));
  const [expanded, setExpanded] = useState<string | null>(state.rules[0]?.key ?? null);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [pending, start] = useTransition();

  const { rules, fallback } = state;
  const blockers = commentBlockers(rules, fallback);
  const ready = blockers.length === 0;
  const editing = Boolean(state.automationId);

  const selectScope = (s: Scope) => {
    if (s === scope || (s === "specific_media" && !media)) return;
    const next = load(saved[s]);
    setScope(s);
    setState(next);
    setExpanded(next.rules[0]?.key ?? null);
    setFallbackOpen(false);
  };

  const setRules = (fn: (r: Rule[]) => Rule[]) => setState((s) => ({ ...s, rules: fn(s.rules) }));
  const patchRule = (k: string, patch: Partial<Rule>) => setRules((rs) => rs.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const patchFallback = (patch: Partial<Rule>) => setState((s) => ({ ...s, fallback: s.fallback ? { ...s.fallback, ...patch } : null }));
  const move = (i: number, d: number) =>
    setRules((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const out = [...rs];
      [out[i], out[j]] = [out[j], out[i]];
      return out;
    });

  const persist = (goLive: boolean) =>
    start(async () => {
      const strip = (r: Rule): RuleInput => { const out: Partial<Rule> = { ...r }; delete out.key; return out as RuleInput; };
      const res = await saveCommentAutomation(
        { automationId: state.automationId, scope, mediaId: media?.id ?? null, oncePerUser: state.oncePerUser, rules: rules.map(strip), fallback: fallback ? strip(fallback) : null },
        goLive,
      );
      toastResult(res);
      if (res?.automationId) {
        const snapshot: ScopeState = { automationId: res.automationId, status: res.status ?? null, oncePerUser: state.oncePerUser, rules: rules.map(strip), fallback: fallback ? strip(fallback) : null };
        setSaved((s) => ({ ...s, [scope]: snapshot }));
        setState((s) => ({ ...s, automationId: res.automationId!, status: res.status ?? s.status }));
      }
    });

  // Preview: the open rule, else the first rule, else the fallback.
  const openRule = fallbackOpen && fallback ? { ...fallback, any: true } : (rules.find((r) => r.key === expanded) ?? rules[0]) ? { ...(rules.find((r) => r.key === expanded) ?? rules[0])!, any: false } : fallback ? { ...fallback, any: true } : null;
  const kw = openRule && !openRule.any ? (openRule.keywords[0] ?? "{keyword}") : "";
  const fill = (t: string) => previewFill(t, { ...vars, keyword: kw });
  const product = openRule?.dmEnabled && openRule.productId ? products.find((p) => p.id === openRule.productId) : null;
  const publicReply = openRule?.publicReplyEnabled ? openRule.publicReplies.find((t) => t.trim()) : null;
  const ruleCount = rules.length + (fallback ? 1 : 0);
  const where = scope === "all_media" ? "Every post & reel" : media?.caption.trim() ? (media.caption.length > 50 ? `${media.caption.slice(0, 49)}…` : media.caption) : "This post";
  const idx = STEPS.findIndex((s) => s.key === step);
  const next = STEPS[idx + 1]?.key;
  const prev = STEPS[idx - 1]?.key;

  return (
    <div className="-mt-2">
      <Link href={returnUrl} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 transition-colors hover:text-gray-800">
        <ChevronLeftIcon className="size-4" /> Back
      </Link>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-black/6 bg-white/80 shadow-sm backdrop-blur-xl lg:h-[min(82vh,880px)]">
          <div className="shrink-0 border-b border-black/6 px-6 pt-5">
            <div className="mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900">{editing ? "Edit Automation" : "Setup Comment Automation"}</h2>
                {state.status && <StatusPill status={state.status} />}
              </div>
              <p className="mt-0.5 text-xs text-gray-400">
                {where} · {ruleCount} {ruleCount === 1 ? "rule" : "rules"}
              </p>
            </div>
            <StepTabs step={step} onStep={setStep} />
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6">
            {step === "setup" && (
              <>
                <Eyebrow>Setup</Eyebrow>
                <h3 className="mb-5 text-xl font-bold text-gray-900">Which post triggers this?</h3>
                <div className="space-y-3">
                  <ChoiceCard
                    on={scope === "specific_media"}
                    onClick={() => selectScope("specific_media")}
                    disabled={!media}
                    title="This post or reel"
                    text={media ? "Automate comments on this specific post or reel." : "Pick a post from Posts & Reels to use this option."}
                    aside={
                      media && (
                        <span className="size-16 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                          {media.thumb && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={media.thumb} alt="" className="size-full object-cover" />
                          )}
                        </span>
                      )
                    }
                  />
                  <ChoiceCard
                    on={scope === "all_media"}
                    onClick={() => selectScope("all_media")}
                    title="Any post or reel"
                    text="One automation for every post, reel & carousel, even future posts. A post's own automation wins over this one."
                  />
                </div>
              </>
            )}

            {step === "rules" && (
              <>
                <Eyebrow>Rules</Eyebrow>
                <h3 className="mb-1 text-xl font-bold text-gray-900">What should happen when someone comments?</h3>
                <p className="mb-5 text-xs text-gray-500">
                  Add one rule per topic: Price, Sizes, Delivery… Each rule has its own keywords, public reply and DM. If a comment matches more than one rule, the first matching rule (top to bottom) is used. Mixed-language and
                  transliterated keywords work too.
                </p>

                <div className="mb-3 space-y-3">
                  {rules.map((r, i) => (
                    <div key={r.key} className={cx("overflow-hidden rounded-2xl border border-black/6", !r.enabled && "opacity-60")}>
                      <div className="flex items-center gap-2 bg-gray-50/60 px-4 py-3">
                        <div className="-my-1 flex flex-col">
                          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="text-gray-300 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Move up">
                            <ChevronUpIcon className="size-3.5" />
                          </button>
                          <button type="button" onClick={() => move(i, 1)} disabled={i === rules.length - 1} className="text-gray-300 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Move down">
                            <ChevronDownIcon className="size-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setExpanded(expanded === r.key ? null : r.key);
                            setFallbackOpen(false);
                          }}
                          className="min-w-0 flex-1 text-start"
                        >
                          <p className="truncate text-sm font-bold text-gray-900">{r.name || `Rule ${i + 1}`}</p>
                          <p className="truncate text-[11px] text-gray-500">{r.keywords.length ? `Keywords: ${r.keywords.slice(0, 4).join(", ")}${r.keywords.length > 4 ? "…" : ""}` : "No keywords yet"}</p>
                        </button>
                        <Switch on={r.enabled} onClick={() => patchRule(r.key, { enabled: !r.enabled })} label={r.enabled ? "Turn off" : "Turn on"} />
                        <button type="button" onClick={() => setExpanded(expanded === r.key ? null : r.key)} className="shrink-0 p-1 text-gray-400 hover:text-gray-700" aria-label="Expand">
                          <ChevronDownIcon className={cx("size-4 transition-transform", expanded === r.key && "rotate-180")} />
                        </button>
                        <button
                          type="button"
                          onClick={() => window.confirm("Delete this rule?") && setRules((rs) => rs.filter((x) => x.key !== r.key))}
                          className="shrink-0 p-1 text-gray-300 hover:text-red-500"
                          aria-label="Delete rule"
                        >
                          <TrashIcon className="size-4" />
                        </button>
                      </div>
                      {expanded === r.key && (
                        <div className="space-y-4 border-t border-black/6 px-4 py-4">
                          <div>
                            <p className="mb-1.5 text-xs font-semibold text-gray-700">Rule name</p>
                            <input type="text" value={r.name} maxLength={191} onChange={(e) => patchRule(r.key, { name: e.target.value })} placeholder="e.g. Price" className={inputCls} />
                          </div>
                          <div>
                            <p className="mb-1 text-xs font-semibold text-gray-700">Keywords</p>
                            <p className="mb-2 text-[11px] text-gray-400">When a comment contains any of these words, this rule runs. Whole words, any case.</p>
                            <KeywordInput value={r.keywords} onChange={(keywords) => patchRule(r.key, { keywords })} suggestions={QUICK_KEYWORDS} />
                          </div>
                          <RuleActions rule={r} onChange={(p) => patchRule(r.key, p)} products={products} fallback={false} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const r = blankRule();
                    setRules((rs) => [...rs, r]);
                    setExpanded(r.key);
                    setFallbackOpen(false);
                  }}
                  className="mb-6 w-full rounded-2xl border-2 border-dashed border-gray-200 py-3 text-center text-sm font-semibold text-gray-500 transition-colors hover:border-primary-300 hover:text-primary-600"
                >
                  + Add Rule
                </button>

                <div className="border-t border-black/6 pt-5">
                  <p className="mb-1 text-sm font-bold text-gray-900">Fallback</p>
                  <p className="mb-3 text-xs text-gray-500">Used when a comment doesn&apos;t match any keyword rule above.</p>
                  {!fallback ? (
                    <button
                      type="button"
                      onClick={() => {
                        setState((s) => ({
                          ...s,
                          fallback: {
                            ...blankRule("Any comment"),
                            publicReplies: ["Thanks {name}! 🙏 We have sent you a DM."],
                            dmMessage: "Hi {name}! 🙏 Thanks for your comment.\nReply here with what you're looking for and we'll send you the details.",
                          },
                        }));
                        setFallbackOpen(true);
                        setExpanded(null);
                      }}
                      className="w-full rounded-2xl border-2 border-dashed border-gray-200 py-3 text-center text-sm font-semibold text-gray-500 transition-colors hover:border-primary-300 hover:text-primary-600"
                    >
                      + Add &quot;Any Comment&quot; Fallback
                    </button>
                  ) : (
                    <div className={cx("overflow-hidden rounded-2xl border border-black/6", !fallback.enabled && "opacity-60")}>
                      <div className="flex items-center gap-2 bg-gray-50/60 px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setFallbackOpen(!fallbackOpen);
                            setExpanded(null);
                          }}
                          className="min-w-0 flex-1 text-start"
                        >
                          <p className="text-sm font-bold text-gray-900">Any Comment</p>
                          <p className="text-[11px] text-gray-500">Runs when nothing else matches.</p>
                        </button>
                        <Switch on={fallback.enabled} onClick={() => patchFallback({ enabled: !fallback.enabled })} label="Turn on or off" />
                        <button type="button" onClick={() => setFallbackOpen(!fallbackOpen)} className="shrink-0 p-1 text-gray-400 hover:text-gray-700" aria-label="Expand">
                          <ChevronDownIcon className={cx("size-4 transition-transform", fallbackOpen && "rotate-180")} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!window.confirm("Remove the Any Comment fallback?")) return;
                            setState((s) => ({ ...s, fallback: null }));
                            setFallbackOpen(false);
                          }}
                          className="shrink-0 p-1 text-gray-300 hover:text-red-500"
                          aria-label="Remove fallback"
                        >
                          <TrashIcon className="size-4" />
                        </button>
                      </div>
                      {fallbackOpen && (
                        <div className="border-t border-black/6 px-4 py-4">
                          <RuleActions rule={fallback} onChange={patchFallback} products={products} fallback />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            {step === "advanced" && (
              <>
                <Eyebrow>Advanced</Eyebrow>
                <h3 className="mb-1 text-xl font-bold text-gray-900">Settings</h3>
                <p className="mb-6 text-xs text-gray-500">Fine-tune your automation behaviour.</p>
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4 rounded-2xl border border-black/6 p-4">
                    <div>
                      <p className="text-sm font-bold text-gray-900">Send once per user{scope === "all_media" ? "" : " on this post"}</p>
                      <p className="mt-0.5 text-xs text-gray-500">Stop the same person from triggering this automation again, no matter which rule matches.</p>
                    </div>
                    <Switch size="md" on={state.oncePerUser} onClick={() => setState((s) => ({ ...s, oncePerUser: !s.oncePerUser }))} label="Send once per user" />
                  </div>
                  <InfoCard title="Automation name" text={scope === "all_media" ? 'Named "All posts & reels" automatically.' : "Named from the post caption automatically."} />
                  <InfoCard title="Rule order" text="If a comment matches more than one rule, the first matching rule (top to bottom, in the Rules tab) is used. Only that rule's reply and DM are sent." />
                  <InfoCard title="Your own comments" text="Comments from the shop's account (including these automatic replies) never trigger an automation, and each comment is answered only once." />
                </div>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between border-t border-black/6 px-6 py-4">
            {prev ? (
              <button type="button" onClick={() => setStep(prev)} className="inline-flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
                <ChevronLeftIcon className="size-4" /> Back
              </button>
            ) : (
              <span />
            )}
            {step === "setup" ? (
              <button type="button" onClick={() => setStep("rules")} className="rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-800">
                Next
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" disabled={pending} onClick={() => persist(false)} className="rounded-xl border border-black/10 px-5 py-2.5 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-60">
                  {state.status === "active" ? "Save" : "Save Draft"}
                </button>
                {next && (
                  <button type="button" onClick={() => setStep(next)} className="rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-800">
                    Next
                  </button>
                )}
                <button
                  type="button"
                  disabled={!ready || pending}
                  title={ready ? undefined : blockers.join(" ")}
                  onClick={() => persist(true)}
                  className={cx(
                    "rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors",
                    !ready ? "cursor-not-allowed bg-gray-100 text-gray-400" : next ? "border border-black/10 bg-gray-50 text-gray-700 hover:bg-gray-100" : "bg-gray-900 text-white hover:bg-gray-800",
                  )}
                >
                  {pending ? "Saving…" : editing ? "Save & Go Live" : "Go Live"}
                </button>
              </div>
            )}
          </div>
          {step !== "setup" && !ready && (
            <div className="-mt-2 shrink-0 px-6 pb-4">
              <p className="text-[11px] text-amber-600">Go Live is disabled: {blockers.join(" ")}</p>
            </div>
          )}
        </div>

        {/* Phone preview: UI only, nothing is sent. */}
        <div className="lg:sticky lg:top-20">
          <div className="mx-auto w-[260px] shrink-0">
            <div className="overflow-hidden rounded-[2.25rem] border-[6px] border-gray-900 bg-gray-900 shadow-xl">
              <div className="overflow-hidden rounded-t-[1.75rem] bg-black">
                <div className="flex items-center gap-2 border-b border-gray-100 bg-white px-3 py-2.5">
                  <ChevronLeftIcon className="size-4 text-gray-700" />
                  {account.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={account.avatar} alt="" className="size-6 rounded-full object-cover" />
                  ) : (
                    <span className="flex size-6 items-center justify-center rounded-full bg-primary-100 text-[10px] font-bold text-primary-600">{account.username.slice(0, 1).toUpperCase()}</span>
                  )}
                  <span className="truncate text-xs font-semibold text-gray-900">{account.username}</span>
                </div>
                <div className="flex min-h-[420px] flex-col bg-white">
                  {scope === "specific_media" && media?.thumb ? (
                    <div className="aspect-square shrink-0 bg-gray-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={media.thumb} alt="" className="size-full object-cover" />
                    </div>
                  ) : scope === "all_media" && step === "setup" ? (
                    <div className="flex aspect-square shrink-0 items-center justify-center bg-gray-100">
                      <div className="px-6 text-center">
                        <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-xl bg-white text-primary-500 shadow-sm">
                          <Squares2X2Icon className="size-5" />
                        </div>
                        <p className="text-[11px] text-gray-400">Every post &amp; reel</p>
                      </div>
                    </div>
                  ) : null}

                  {step === "setup" ? (
                    <div className="flex-1 p-3">
                      <p className="text-[11px] text-gray-400">{scope === "all_media" ? "This automation watches comments on every post and reel, including future ones." : "This is the post your automation watches for comments."}</p>
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col justify-end space-y-2.5 p-3">
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-gray-100 px-3 py-2 text-xs text-gray-700">&quot;{!openRule || openRule.any ? "Love this 😍" : `${openRule.keywords[0] ?? "price"} please?`}&quot;</div>
                      </div>
                      {!openRule ? (
                        <p className="text-center text-[11px] text-gray-400">Add a rule to preview its reply here.</p>
                      ) : (
                        <>
                          {publicReply && (
                            <div className="flex justify-start">
                              <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-primary-50 px-3 py-2 text-[11px] text-primary-700">
                                <span className="mb-0.5 block text-[9px] font-bold tracking-wide text-primary-400 uppercase">Public reply</span>
                                {fill(publicReply)}
                              </div>
                            </div>
                          )}
                          {openRule.dmEnabled && (openRule.dmMessage.trim() || product) && (
                            <div className="flex justify-end">
                              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary-600 px-3 py-2 text-xs whitespace-pre-line text-white">
                                <span className="mb-0.5 block text-[9px] font-bold tracking-wide text-white/60 uppercase">DM</span>
                                {fill(openRule.dmMessage).trim()}
                                {product && `${openRule.dmMessage.trim() ? "\n\n" : ""}🛍 ${product.name}${product.price ? ` · from ${product.price}` : ""}\n👉 ${product.url}`}
                              </div>
                            </div>
                          )}
                          {!openRule.publicReplyEnabled && !openRule.dmEnabled && <p className="text-center text-[11px] text-gray-400">Turn on a reply or DM to preview it here.</p>}
                        </>
                      )}
                    </div>
                  )}
                  <div className="border-t border-gray-100 px-3 py-2">
                    <div className="rounded-full bg-gray-100 px-3 py-1.5 text-[11px] text-gray-400">Message…</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepTabs({ step, onStep }: { step: Step; onStep: (s: Step) => void }) {
  return (
    <div className="-mb-px flex items-center gap-1 overflow-x-auto">
      {STEPS.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onStep(t.key)}
          className={cx(
            "shrink-0 rounded-t-xl border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors",
            step === t.key ? "border-primary-600 bg-gray-50 text-gray-900" : "border-transparent text-gray-400 hover:text-gray-600",
          )}
        >
          {t.label}
          <span className={cx("block text-[10px] font-normal", step === t.key ? "text-gray-500" : "text-gray-300")}>{t.sub}</span>
        </button>
      ))}
    </div>
  );
}

function Eyebrow({ children }: { children: string }) {
  return <p className="mb-1 text-[11px] font-bold tracking-wide text-primary-600 uppercase">{children}</p>;
}

function InfoCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-black/6 p-4">
      <p className="text-sm font-bold text-gray-900">{title}</p>
      <p className="mt-0.5 text-xs text-gray-500">{text}</p>
    </div>
  );
}

/** "What should happen" fields of one rule: public reply, DM (+ product) and quote lead. */
function RuleActions({ rule, onChange, products, fallback }: { rule: RuleInput; onChange: (p: Partial<RuleInput>) => void; products: Product[]; fallback: boolean }) {
  const replies = rule.publicReplies.length ? rule.publicReplies : [""];
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-black/6 p-3.5">
        <div className="mb-1 flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-gray-900">Reply publicly to the comment</p>
          <Switch on={rule.publicReplyEnabled} onClick={() => onChange({ publicReplyEnabled: !rule.publicReplyEnabled })} label="Reply publicly" />
        </div>
        <p className="mb-2 text-[11px] text-gray-500">Posted under the comment. Add a few variations: one is picked at random so replies don&apos;t look like spam.</p>
        {rule.publicReplyEnabled && (
          <>
            <div className="space-y-2">
              {replies.map((v, i) => (
                <div key={i} className="flex items-start gap-2">
                  <textarea
                    rows={2}
                    value={v}
                    maxLength={1000}
                    onChange={(e) => onChange({ publicReplies: replies.map((x, j) => (j === i ? e.target.value : x)) })}
                    placeholder="e.g. Thanks {name}! Sent you the details in DM 📩"
                    className={inputCls}
                  />
                  {replies.length > 1 && (
                    <button type="button" onClick={() => onChange({ publicReplies: replies.filter((_, j) => j !== i) })} className="mt-2 shrink-0 text-gray-300 hover:text-red-500" title="Remove variation">
                      <XMarkIcon className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {replies.length < 5 && (
              <button type="button" onClick={() => onChange({ publicReplies: [...replies, ""] })} className="mt-2 text-xs font-semibold text-primary-600 hover:text-primary-700">
                + Add variation
              </button>
            )}
            <PlaceholderTip noKeyword={fallback} />
          </>
        )}
      </div>

      <div className="rounded-xl border border-black/6 p-3.5">
        <div className="mb-1 flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-gray-900">Send a DM</p>
          <Switch on={rule.dmEnabled} onClick={() => onChange({ dmEnabled: !rule.dmEnabled })} label="Send a DM" />
        </div>
        <p className="mb-2 text-[11px] text-gray-500">A private message to the commenter. Instagram allows one private reply per comment, within 7 days.</p>
        {rule.dmEnabled && (
          <>
            <textarea rows={4} value={rule.dmMessage} maxLength={1000} onChange={(e) => onChange({ dmMessage: e.target.value })} placeholder="Hi {name}! 🙏 Here are the details…" className={inputCls} />
            <PlaceholderTip noKeyword={fallback} />
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-semibold text-gray-700">
                Attach a product <span className="font-normal text-gray-400">(optional)</span>
              </p>
              <select value={rule.productId ?? ""} onChange={(e) => onChange({ productId: e.target.value ? Number(e.target.value) : null })} className={inputCls}>
                <option value="">No product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-gray-400">Adds the product name, starting price and a link to order it.</p>
            </div>
          </>
        )}
      </div>

      <div className="flex items-start justify-between gap-3 rounded-xl border border-black/6 p-3.5">
        <span>
          <span className="block text-sm font-bold text-gray-900">Add to Quote requests</span>
          <span className="block text-[11px] text-gray-500">Creates a lead in the store admin so the team can follow up (once a day per person).</span>
        </span>
        <Switch on={rule.createQuote} onClick={() => onChange({ createQuote: !rule.createQuote })} label="Add to Quote requests" />
      </div>

      {!rule.publicReplyEnabled && !rule.dmEnabled && <p className="text-[11px] text-amber-600">Turn on &quot;Reply publicly&quot; or &quot;Send a DM&quot;: a rule with neither can never respond.</p>}
    </div>
  );
}
