import Link from "next/link";
import type { Icon } from "@/components/ui";
import { cx } from "@/components/ui";

export type TabItem = { key: string; label: string; href: string; badge?: number | null; badgeTone?: "red" | "gray"; icon?: Icon };

/** Filament list tabs: a centred white pill bar above the table. */
export function Tabs({ tabs, active }: { tabs: TabItem[]; active: string }) {
  return (
    <nav className="mx-auto flex w-fit max-w-full gap-x-1 overflow-x-auto rounded-xl bg-white p-2 shadow-sm ring-1 ring-gray-950/5" aria-label="Tabs">
      {tabs.map((t) => {
        const on = t.key === active;
        const IconCmp = t.icon;
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={cx(
              "flex items-center gap-x-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium outline-none transition duration-75",
              on ? "bg-gray-50 text-primary-600" : "text-gray-500 hover:bg-gray-50 hover:text-gray-700",
            )}
          >
            {IconCmp && <IconCmp className={cx("size-5", on ? "text-primary-600" : "text-gray-400")} aria-hidden />}
            {t.label}
            {t.badge ? (
              <span
                className={cx(
                  "rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset",
                  t.badgeTone === "red" ? "bg-red-50 text-red-600 ring-red-600/10" : "bg-gray-50 text-gray-600 ring-gray-600/10",
                )}
              >
                {t.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
