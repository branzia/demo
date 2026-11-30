"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUturnLeftIcon, ChatBubbleLeftIcon, CheckIcon, EyeIcon, EyeSlashIcon, TrashIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { ShieldCheckIcon } from "@heroicons/react/24/outline";
import { cx } from "@/components/ui";
import { toastResult } from "@/components/admin/social-client";
import { deleteComment, hideComment, ignoreComment, replyToComment, saveProtection } from "@/modules/social/admin-actions";

const chip = "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold";

/** Reply box + Reply / Mark done / Chat / Hide / Restore / Delete links under one comment. */
export function CommentActions({
  id,
  status,
  contactId,
  isVideo,
  canDelete,
}: {
  id: number;
  status: string;
  contactId: number | null;
  isVideo: boolean;
  canDelete: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const canReply = status === "new" || status === "ignored";
  const hidden = status === "hidden";
  const run = (fn: () => Promise<{ ok?: string; error?: string } | undefined>, confirm?: string) => {
    if (confirm && !window.confirm(confirm)) return;
    start(async () => toastResult(await fn()));
  };
  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);

  const send = () =>
    start(async () => {
      setError(undefined);
      const r = await replyToComment(id, text);
      if (r?.error) setError(r.error);
      else {
        toastResult(r);
        setText("");
        setOpen(false);
      }
    });

  return (
    <>
      {canReply && open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="mt-3 rounded-xl border border-gray-200 bg-white focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
        >
          <textarea
            ref={ref}
            rows={2}
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Write a public reply…"
            className="block w-full resize-none border-0 bg-transparent px-3.5 pt-3 text-sm focus:ring-0 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 px-2 pb-2">
            <span className="hidden ps-1.5 text-[11px] text-gray-400 sm:inline">Posted publicly on the {isVideo ? "reel" : "post"} · Ctrl+Enter to send</span>
            <div className="ms-auto flex items-center gap-1">
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-100">
                Cancel
              </button>
              <button type="submit" disabled={pending || !text.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-70">
                {pending ? "Sending…" : "Send reply"}
              </button>
            </div>
          </div>
        </form>
      )}
      {error && <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>}

      {!open && (
        <div className={cx("-ms-2 mt-2 flex flex-wrap items-center gap-0.5", pending && "opacity-60")}>
          {canReply && (
            <button type="button" onClick={() => setOpen(true)} className={cx(chip, "text-primary-600 hover:bg-primary-50")}>
              <ArrowUturnLeftIcon className="size-3.5" /> Reply
            </button>
          )}
          {status === "new" && (
            <button type="button" onClick={() => run(() => ignoreComment(id))} className={cx(chip, "text-gray-500 hover:bg-gray-100")}>
              <CheckIcon className="size-3.5" /> Mark done
            </button>
          )}
          {contactId && (
            <Link href={`/admin/instagram/inbox?contact=${contactId}`} className={cx(chip, "text-gray-500 hover:bg-gray-100")}>
              <ChatBubbleLeftIcon className="size-3.5" /> Chat
            </Link>
          )}
          {canDelete &&
            (hidden ? (
              <button type="button" onClick={() => run(() => hideComment(id, false), "Restore this comment so it's publicly visible again?")} className={cx(chip, "text-primary-600 hover:bg-primary-50")}>
                <EyeIcon className="size-3.5" /> Restore
              </button>
            ) : (
              <button
                type="button"
                onClick={() => run(() => hideComment(id, true), "Hide this comment? It stays on the post but isn't shown publicly. You can restore it later.")}
                className={cx(chip, "text-gray-500 hover:bg-amber-50 hover:text-amber-700")}
              >
                <EyeSlashIcon className="size-3.5" /> Hide
              </button>
            ))}
          {canDelete && (
            <button type="button" onClick={() => run(() => deleteComment(id), "Permanently delete this comment? This cannot be undone.")} className={cx(chip, "text-gray-500 hover:bg-rose-50 hover:text-rose-700")}>
              <TrashIcon className="size-3.5" /> Delete
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** "Comment protection" trigger + slide-over: blocklist words and the hide-links switch. */
export function ProtectionPanel({ enabled, hideLinks, words, canEdit, trigger }: { enabled: boolean; hideLinks: boolean; words: string[]; canEdit: boolean; trigger: "header" | "rail" }) {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(enabled);
  const [links, setLinks] = useState(hideLinks);
  const [list, setList] = useState(words);
  const [draft, setDraft] = useState("");
  const [pending, start] = useTransition();
  const show = () => {
    setOn(enabled);
    setLinks(hideLinks);
    setList(words);
    setOpen(true);
  };
  const add = () => {
    const next = [...list];
    for (const w of draft.split(/[\n,]+/).map((x) => x.trim())) {
      if (w && next.length < 100 && !next.some((x) => x.toLowerCase() === w.toLowerCase())) next.push(w);
    }
    setList(next);
    setDraft("");
  };

  let button: ReactNode;
  if (trigger === "header") {
    button = (
      <button type="button" onClick={show} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-950 shadow-sm ring-1 ring-gray-950/10 hover:bg-gray-50">
        <ShieldCheckIcon className="size-5 text-gray-400" /> Comment protection
      </button>
    );
  } else {
    button = (
      <button type="button" onClick={show} className="mt-4 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
        {enabled ? "Edit blocklist" : "Turn on"}
      </button>
    );
  }

  return (
    <>
      {button}
      {open && (
        <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Comment Protection">
          <div className="absolute inset-0 bg-gray-950/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-black/6 px-6 py-5">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <ShieldCheckIcon className="size-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">Comment Protection</h2>
                  <p className="mt-1 text-sm text-gray-500">No AI, just your own words. When a comment contains one of them, it&apos;s hidden automatically, before your audience sees it.</p>
                </div>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="shrink-0 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Close">
                <XMarkIcon className="size-5" />
              </button>
            </div>
            <div className="flex-1 space-y-7 overflow-y-auto px-6 py-6">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3.5">
                <span>
                  <span className="block text-sm font-semibold text-gray-900">Enable Comment Protection</span>
                  <span className="block text-xs text-gray-500">Applies to every connected channel.</span>
                </span>
                <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3.5">
                <span>
                  <span className="block text-sm font-semibold text-gray-900">Also hide comments with links</span>
                  <span className="block text-xs text-gray-500">Catches &quot;visit my page&quot; spam and scam links.</span>
                </span>
                <input type="checkbox" checked={links} onChange={(e) => setLinks(e.target.checked)} className="size-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
              </label>
              <div>
                <div className="mb-1 flex items-baseline justify-between">
                  <p className="text-sm font-semibold text-gray-900">Blocklist words &amp; phrases</p>
                  <span className="text-xs text-gray-400 tabular-nums">{list.length}/100</span>
                </div>
                <p className="mb-2.5 text-xs text-gray-500">Whole words, any case, e.g. &quot;scam&quot;, &quot;fake&quot;, insults.</p>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      add();
                    }
                  }}
                  placeholder="Type a word or phrase and press Enter…"
                  className="mb-3 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm focus:border-primary-500 focus:ring-primary-500"
                />
                {list.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {list.map((w, i) => (
                      <span key={w} className="inline-flex items-center gap-1 rounded-lg bg-gray-100 py-1 ps-2.5 pe-1 text-xs font-medium text-gray-700">
                        {w}
                        <button type="button" onClick={() => setList(list.filter((_, k) => k !== i))} className="rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700" aria-label={`Remove ${w}`}>
                          <XMarkIcon className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-400">No words yet. Protection won&apos;t act on words until you add at least one.</p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-black/6 px-6 py-4">
              <button type="button" onClick={() => setOpen(false)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100">
                Cancel
              </button>
              <button
                type="button"
                disabled={!canEdit || pending}
                title={canEdit ? undefined : "You need the Automations permission to change this."}
                onClick={() =>
                  start(async () => {
                    const r = await saveProtection(on, links, draft.trim() ? [...list, draft.trim()] : list);
                    toastResult(r);
                    if (r?.ok) setOpen(false);
                  })
                }
                className="rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
              >
                {pending ? "Saving…" : "Save settings"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
