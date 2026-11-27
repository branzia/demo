import type { ReactNode } from "react";
import Link from "next/link";
import { FunnelIcon } from "@heroicons/react/24/outline";

/**
 * Filament table filters: a funnel button with a count badge that opens a small GET form.
 * `keep` holds other query params (tab, search) so filtering doesn't lose them.
 */
export function FilterMenu({ active, keep = {}, resetHref, children }: { active: number; keep?: Record<string, string | undefined>; resetHref: string; children: ReactNode }) {
  return (
    <details className="relative">
      <summary className="relative flex cursor-pointer list-none items-center rounded-lg p-2 text-gray-400 transition hover:bg-gray-50 hover:text-gray-500 [&::-webkit-details-marker]:hidden" aria-label="Filter">
        <FunnelIcon className="size-5" />
        {active > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-md bg-primary-50 px-1 text-[10px] font-semibold text-primary-700 ring-1 ring-primary-600/20">{active}</span>}
      </summary>
      <form className="absolute right-0 z-20 mt-2 w-80 space-y-4 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-950/5">
        {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <div className="flex items-center justify-between">
          <h4 className="text-base font-semibold text-gray-950">Filters</h4>
          <Link href={resetHref} className="text-sm font-semibold text-red-600 hover:text-red-500">Reset</Link>
        </div>
        {children}
        <button className="w-full rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-700">Apply filters</button>
      </form>
    </details>
  );
}
