"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeftIcon, LockClosedIcon, PaperAirplaneIcon, PlusIcon, UserIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { UserCircleIcon } from "@heroicons/react/24/outline";
import { cx } from "@/components/ui";
import { toastResult } from "@/components/admin/social-client";
import { addTag, removeTag, saveNote, savePhone, sendInboxProduct, sendInboxReply, toggleBot } from "@/modules/social/admin-actions";

type Pane = "list" | "thread";
const Ctx = createContext<{ pane: Pane; setPane: (p: Pane) => void; details: boolean; setDetails: (o: boolean) => void }>({
  pane: "list",
  setPane: () => {},
  details: false,
  setDetails: () => {},
});

/** Three-pane inbox: conversation list, thread, contact details. Refreshes every 15 s. */
export function InboxShell({ selected, list, thread, details }: { selected: boolean; list: ReactNode; thread: ReactNode; details: ReactNode }) {
  const router = useRouter();
  const [pane, setPane] = useState<Pane>(selected ? "thread" : "list");
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the details pane starts open on wide screens only
    setOpen(window.innerWidth >= 1800);
  }, []);
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 15_000);
    return () => clearInterval(t);
  }, [router]);

  return (
    <Ctx.Provider value={{ pane, setPane, details: open, setDetails: setOpen }}>
      <div className="relative flex h-[calc(100dvh-10rem)] min-h-[34rem] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-950/5">
        <section className={cx("w-full flex-col border-e border-gray-200 md:flex md:w-[300px] xl:w-[340px] md:shrink-0", pane === "list" ? "flex" : "hidden")}>{list}</section>
        <section className={cx("min-w-0 flex-1 flex-col bg-gray-50/60 md:flex", pane === "thread" ? "flex" : "hidden")}>{thread}</section>
        {selected && open && (
          <>
            <div onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-gray-950/40 min-[1800px]:hidden" />
            <aside className="fixed inset-y-0 end-0 z-40 w-[85%] max-w-sm overflow-y-auto border-s border-gray-200 bg-white shadow-2xl min-[1800px]:static min-[1800px]:w-[300px] min-[1800px]:shrink-0 min-[1800px]:shadow-none">
              <div className="flex justify-end p-2 min-[1800px]:hidden">
                <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" onClick={() => setOpen(false)} aria-label="Close">
                  <XMarkIcon className="size-5" />
                </button>
              </div>
              {details}
            </aside>
          </>
        )}
      </div>
    </Ctx.Provider>
  );
}

/** Opening a conversation on a phone switches to the thread pane. */
export function ShowThread({ children }: { children: ReactNode }) {
  const { setPane } = useContext(Ctx);
  return <div onClick={() => setPane("thread")}>{children}</div>;
}

export function BackToList() {
  const { setPane } = useContext(Ctx);
  return (
    <button type="button" className="-ms-1 rounded-lg p-1 text-gray-400 hover:bg-gray-100 md:hidden" onClick={() => setPane("list")} aria-label="Back to conversations">
      <ChevronLeftIcon className="size-5" />
    </button>
  );
}

export function DetailsToggle() {
  const { details, setDetails } = useContext(Ctx);
  return (
    <button type="button" onClick={() => setDetails(!details)} title="Contact details" className={cx("rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600", details && "bg-gray-100 text-gray-700")}>
      <UserCircleIcon className="size-5" />
    </button>
  );
}

/** Keeps the message list scrolled to the newest message. */
export function ThreadScroll({ children, contactId, count }: { children: ReactNode; contactId: number; count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [contactId, count]);
  return (
    <div ref={ref} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      {children}
    </div>
  );
}

/** Reply box: Enter sends, Shift+Enter is a new line. Plus "Send a product…". */
export function Composer({ contactId, products, paused }: { contactId: number; products: { id: number; name: string }[]; paused: boolean }) {
  const [text, setText] = useState("");
  const [product, setProduct] = useState("");
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const send = () => {
    if (!text.trim()) return;
    start(async () => {
      const r = await sendInboxReply(contactId, text);
      if (r?.error) toastResult(r);
      else {
        setText("");
        if (ref.current) ref.current.style.height = "auto";
      }
    });
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="shrink-0 border-t border-gray-200 bg-white p-3"
    >
      <div className="flex items-end gap-2 rounded-2xl bg-gray-100 p-1.5 ps-4 ring-primary-600 transition focus-within:bg-white focus-within:ring-2">
        <textarea
          ref={ref}
          rows={1}
          value={text}
          maxLength={1000}
          placeholder="Write a reply…"
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          className="max-h-40 flex-1 resize-none border-0 bg-transparent px-0 py-2 text-sm text-gray-950 placeholder:text-gray-400 focus:ring-0 focus:outline-none"
        />
        <button type="submit" disabled={pending || !text.trim()} title="Send" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-40">
          <PaperAirplaneIcon className={cx("size-4", pending && "animate-pulse")} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="hidden text-[11px] text-gray-400 sm:block">
          <kbd className="font-sans font-semibold">Enter</kbd> to send · <kbd className="font-sans font-semibold">Shift + Enter</kbd> for a new line
          {!paused && " · Replying pauses automation for this chat"}
        </p>
        <div className="flex items-center gap-1.5">
          <select value={product} onChange={(e) => setProduct(e.target.value)} className="max-w-48 rounded-lg border-0 bg-gray-100 py-1 ps-2 pe-7 text-xs text-gray-700 focus:ring-2 focus:ring-primary-600" aria-label="Send a product">
            <option value="">Send a product…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!product || pending}
            onClick={() =>
              start(async () => {
                const r = await sendInboxProduct(contactId, Number(product));
                toastResult(r);
                if (r?.ok) setProduct("");
              })
            }
            className="rounded-lg bg-gray-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </div>
    </form>
  );
}

const field = "block w-full rounded-lg border-0 bg-gray-100 px-3 py-2 text-xs text-gray-950 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-primary-600";

export function BotToggle({ contactId, paused, resumeIn, hours }: { contactId: number; paused: boolean; resumeIn: string | null; hours: number }) {
  const [pending, start] = useTransition();
  const run = () => start(async () => toastResult(await toggleBot(contactId)));
  if (paused) {
    return (
      <div className="rounded-xl bg-blue-50 p-3 ring-1 ring-blue-600/10">
        <p className="flex items-center gap-2 text-sm font-medium text-blue-700">
          <UserIcon className="size-4 shrink-0" /> You&apos;re handling this chat
        </p>
        {resumeIn && <p className="mt-1 text-xs text-blue-700/70">Automatic replies resume {resumeIn}.</p>}
        <button type="button" disabled={pending} onClick={run} className="mt-2.5 w-full rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-sm ring-1 ring-blue-600/10 hover:bg-blue-50 disabled:opacity-60">
          Hand back to automation
        </button>
      </div>
    );
  }
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ring-gray-200 transition hover:bg-gray-50">
      <input type="checkbox" checked={false} disabled={pending} onChange={run} className="mt-0.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
      <span>
        <span className="block text-sm font-medium text-gray-950">Pause automation</span>
        <span className="block text-xs text-gray-500">No automatic replies to this person for {hours} hours.</span>
      </span>
    </label>
  );
}

export function PhoneForm({ contactId, phone }: { contactId: number; phone: string }) {
  const [v, setV] = useState(phone);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => toastResult(await savePhone(contactId, v)));
      }}
      className="flex gap-1.5"
    >
      <input type="tel" value={v} onChange={(e) => setV(e.target.value)} placeholder="10-digit mobile" className={field} aria-label="Phone" />
      <button type="submit" disabled={pending} className="shrink-0 rounded-lg bg-gray-900 px-3 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-60">
        Save
      </button>
    </form>
  );
}

export function TagEditor({ contactId, tags }: { contactId: number; tags: string[] }) {
  const [v, setV] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      {tags.length > 0 && (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-md bg-primary-50 py-1 ps-2 pe-1 text-xs font-medium text-primary-700 ring-1 ring-primary-600/10">
              {t}
              <button type="button" disabled={pending} onClick={() => start(async () => toastResult(await removeTag(contactId, t)))} className="rounded p-0.5 text-primary-400 hover:bg-primary-100 hover:text-primary-700" aria-label={`Remove ${t}`}>
                <XMarkIcon className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!v.trim()) return;
          start(async () => {
            toastResult(await addTag(contactId, v));
            setV("");
          });
        }}
        className="relative"
      >
        <input type="text" value={v} maxLength={30} onChange={(e) => setV(e.target.value)} placeholder="e.g. bulk order, VIP" className={cx(field, "pe-9")} aria-label="Add a tag" />
        <button type="submit" disabled={pending} className="absolute end-1 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-gray-400 hover:text-primary-600" aria-label="Add tag">
          <PlusIcon className="size-3.5" />
        </button>
      </form>
    </>
  );
}

export function NoteEditor({ contactId, note }: { contactId: number; note: string }) {
  const [v, setV] = useState(note);
  const [pending, start] = useTransition();
  return (
    <>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-950">Private note</p>
        <span className="flex items-center gap-1 text-[11px] text-gray-400">
          <LockClosedIcon className="size-3" /> Staff only
        </span>
      </div>
      <textarea
        rows={3}
        value={v}
        maxLength={2000}
        onChange={(e) => setV(e.target.value)}
        placeholder="e.g. Wants 5 units by Friday"
        className="block w-full rounded-lg border-0 bg-amber-50/70 px-3 py-2 text-sm text-gray-800 ring-1 ring-amber-200/60 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-primary-600"
      />
      {v !== note && (
        <button type="button" disabled={pending} onClick={() => start(async () => toastResult(await saveNote(contactId, v)))} className="mt-2 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-500 disabled:opacity-60">
          Save note
        </button>
      )}
    </>
  );
}
