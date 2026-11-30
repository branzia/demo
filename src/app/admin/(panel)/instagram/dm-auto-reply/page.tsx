import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDownIcon, ChevronUpIcon, PlusIcon } from "@heroicons/react/20/solid";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { asList } from "@/modules/social/admin";
import { moveDmAutomation } from "@/modules/social/admin-actions";
import { cx } from "@/components/ui";
import { card, darkBtn, StatusFilterBar, StatusPill } from "@/components/admin/social";
import { ActButton, DmPreview } from "@/components/admin/social-client";
import { RowActions } from "@/components/admin/social-rows";
import { SavedToast } from "./saved-toast";
import { ago } from "@/components/admin/time";

export const metadata: Metadata = { title: "DM auto replies" };

const STATUSES = ["all", "active", "paused", "draft"] as const;
const FROM = "/admin/instagram/dm-auto-reply";

export default async function DmAutoReplies({ searchParams }: PageProps<"/admin/instagram/dm-auto-reply">) {
  await requireAdmin("instagram.edit");
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status) ?? "all";
  const [byStatus, rows] = await Promise.all([
    db.automation.groupBy({ by: ["status"], where: { trigger: "dm" }, _count: { _all: true } }),
    db.automation.findMany({
      where: { trigger: "dm", ...(status !== "all" && { status }) },
      include: { product: { select: { name: true } } },
      orderBy: [{ matchAny: "asc" }, { priority: "desc" }, { id: "asc" }],
    }),
  ]);
  const n = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
  const counts = { all: byStatus.reduce((t, b) => t + b._count._all, 0), active: n("active"), paused: n("paused"), draft: n("draft") };
  const keywordIds = rows.filter((a) => !a.matchAny).map((a) => a.id);
  const createUrl = "/admin/instagram/dm-auto-reply/builder";

  return (
    <div className="space-y-6">
      <SavedToast saved={typeof sp.saved === "string" ? sp.saved : undefined} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-xs text-gray-400">
            <Link href="/admin/instagram/automations" className="hover:text-gray-600">
              Automations
            </Link>
            <span className="mx-1">/</span> DM auto replies
          </p>
          <h1 className="text-2xl font-extrabold text-gray-900">DM auto replies</h1>
        </div>
        <Link href={createUrl} className={cx(darkBtn, "shrink-0")}>
          <PlusIcon className="size-4" /> Create Auto-Reply
        </Link>
      </div>

      <StatusFilterBar counts={counts} current={status} href={(k) => (k === "all" ? "?" : `?status=${k}`)} />

      {counts.all === 0 ? (
        <div className="grid grid-cols-1 items-start gap-8 pt-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div>
            <p className="mb-2 text-[11px] font-bold tracking-wide text-primary-600 uppercase">No auto-replies yet</p>
            <h2 className="mb-3 text-2xl leading-tight font-extrabold text-gray-900 sm:text-3xl">Stop typing the same reply again and again.</h2>
            <p className="mb-6 max-w-md text-sm text-gray-500">Set a keyword, write a reply once, and let the shop answer matching DMs automatically.</p>
            <ol className="mb-7 space-y-3">
              {["Someone DMs you with a trigger keyword", "The matching auto-reply is sent", "The conversation appears in your Inbox"].map((step, i) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gray-900 text-xs font-bold text-white">{i + 1}</span>
                  <span className="mt-0.5 text-sm text-gray-700">{step}</span>
                </li>
              ))}
            </ol>
            <Link href={createUrl} className={darkBtn}>
              <PlusIcon className="size-4" /> Create your first auto-reply
            </Link>
          </div>
          <DmPreview customerText="Hi, what's the price?" replyText="Hi! 🙏 Which item would you like the price for? Tap a product below or tell us what you're looking for." />
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/10 p-10 text-center">
          <p className="text-sm text-gray-500">No {status} auto-replies right now.</p>
        </div>
      ) : (
        <>
          <div className={cx(card, "overflow-hidden")}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-black/6 text-[11px] font-bold tracking-wide text-gray-400 uppercase">
                    {["Order", "Name", "Trigger", "Reply", "Status", "Triggered", "Updated", "Actions"].map((h) => (
                      <th key={h} className={cx("px-5 py-3", h === "Triggered" ? "text-center" : h === "Actions" ? "text-end" : "text-start")}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {rows.map((a) => {
                    const pos = keywordIds.indexOf(a.id);
                    const kws = asList(a.keywords);
                    return (
                      <tr key={a.id} className="align-top hover:bg-gray-50/60">
                        <td className="px-5 py-4">
                          {a.matchAny ? (
                            <span className="text-[11px] text-gray-300">last</span>
                          ) : (
                            <div className="flex flex-col items-center gap-0.5">
                              {pos > 0 ? (
                                <ActButton action={moveDmAutomation.bind(null, a.id, -1)} title="Move up" className="text-gray-400 hover:text-gray-800">
                                  <ChevronUpIcon className="size-3.5" />
                                </ActButton>
                              ) : (
                                <ChevronUpIcon className="size-3.5 text-gray-400 opacity-30" />
                              )}
                              {pos < keywordIds.length - 1 ? (
                                <ActButton action={moveDmAutomation.bind(null, a.id, 1)} title="Move down" className="text-gray-400 hover:text-gray-800">
                                  <ChevronDownIcon className="size-3.5" />
                                </ActButton>
                              ) : (
                                <ChevronDownIcon className="size-3.5 text-gray-400 opacity-30" />
                              )}
                            </div>
                          )}
                        </td>
                        <td className="max-w-44 truncate px-5 py-4 font-semibold text-gray-900">{a.name}</td>
                        <td className="px-5 py-4">
                          {a.matchAny ? (
                            <span className="inline-block rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-700">Any message</span>
                          ) : (
                            <div className="flex max-w-60 flex-wrap gap-1">
                              {kws.slice(0, 6).map((k) => (
                                <span key={k} className="inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                                  {k}
                                </span>
                              ))}
                              {kws.length > 6 && <span className="text-[11px] text-gray-400">+{kws.length - 6}</span>}
                            </div>
                          )}
                        </td>
                        <td className="max-w-64 px-5 py-4">
                          <p className="truncate text-xs text-gray-500">{a.dmMessage || "—"}</p>
                          {a.product && <p className="truncate text-[11px] text-gray-400">🛍 {a.product.name}</p>}
                        </td>
                        <td className="px-5 py-4">
                          <StatusPill status={a.status} />
                        </td>
                        <td className="px-5 py-4 text-center font-semibold text-gray-600">{a.runsCount}</td>
                        <td className="px-5 py-4 text-xs whitespace-nowrap text-gray-400">{ago(a.updatedAt)}</td>
                        <td className="px-5 py-4">
                          <RowActions automation={a} from={FROM} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-[11px] text-gray-400">Replies are checked top to bottom: the first matching one is sent. &quot;Any message&quot; only answers when nothing else matched, at most once every 6 hours per person.</p>
        </>
      )}
    </div>
  );
}
