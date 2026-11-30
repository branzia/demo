"use client";

import { useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "@/components/ui";

const noop = () => () => {};

/** A view-only modal (Filament action with no submit button): an icon trigger, content and Close. */
export function InfoModal({ label, icon, title, children }: { label: string; icon: ReactNode; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} title={label} aria-label={label} className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600">
        <span className="[&>svg]:size-5" aria-hidden>
          {icon}
        </span>
      </button>
      {mounted &&
        createPortal(
          <dialog ref={ref} onClick={(e) => e.target === ref.current && ref.current?.close()} className="inset-0 m-auto w-full max-w-md bg-transparent px-4 backdrop:bg-gray-950/50">
            <div className="rounded-xl bg-white text-left shadow-xl ring-1 ring-gray-950/5">
              <header className="flex items-start gap-3 px-6 pt-6">
                <h2 className="min-w-0 flex-1 text-base font-semibold text-gray-950">{title}</h2>
                <button type="button" onClick={() => ref.current?.close()} className="-m-1.5 rounded-lg p-1.5 text-gray-400 hover:text-gray-500" aria-label="Close">
                  <XMarkIcon className="size-5" />
                </button>
              </header>
              <div className="px-6 py-5">{children}</div>
              <footer className="px-6 pb-6">
                <Button type="button" variant="secondary" onClick={() => ref.current?.close()}>
                  Close
                </Button>
              </footer>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
