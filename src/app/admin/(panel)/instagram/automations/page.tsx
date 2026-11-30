import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { asList, shortCaption, triggerLabel } from "@/modules/social/admin";
import { cx } from "@/components/ui";
import { card, darkBtn, mediaPreview, StatusFilterBar, StatusPill } from "@/components/admin/social";
import { NavSelect, SearchBox } from "@/components/admin/social-client";
import { RowActions } from "@/components/admin/social-rows";
import { ago } from "@/components/admin/time";

export const metadata: Metadata = { title: "All Automations" };

const STATUSES = ["all", "active", "paused", "draft"] as const;

export default async function AllAutomations({ searchParams }: PageProps<"/admin/instagram/automations">) {
  await requireAdmin("instagram.edit");
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status) ?? "all";
  const type = sp.type === "comment" || sp.type === "dm" ? sp.type : "all";
  const term = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";

  const [byStatus, triggered, rowsRaw] = await Promise.all([
    db.automation.groupBy({ by: ["status"], _count: { _all: true } }),
    db.automation.aggregate({ _sum: { runsCount: true } }),
    db.automation.findMany({
      where: { ...(status !== "all" && { status }), ...(type !== "all" && { trigger: type }) },
      include: { rules: true, media: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  const n = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
  const counts = { all: byStatus.reduce((t, b) => t + b._count._all, 0), active: n("active"), paused: n("paused"), draft: n("draft") };
  const rows = rowsRaw
    .sort((a, b) => Number(b.status === "active") - Number(a.status === "active"))
    .filter(
      (a) =>
        !term ||
        [a.name, ...asList(a.keywords), a.dmMessage, a.media?.caption, ...a.rules.flatMap((r) => [r.name, r.dmMessage, ...asList(r.keywords), ...asList(r.publicReplies)])]
          .join(" ")
          .toLowerCase()
          .includes(term),
    );
  const base = { status: status === "all" ? undefined : status, type: type === "all" ? undefined : type, q: term || undefined };
  const href = (s: string) => {
    const q = new URLSearchParams(Object.entries({ ...base, status: s === "all" ? undefined : s }).filter(([, v]) => v) as [string, string][]);
    return `?${q.toString()}`;
  };
  const from = `/admin/instagram/automations${href(status)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">All Automations</h1>
          <p className="mt-1 text-sm text-gray-500">Every comment automation and DM auto reply, Instagram and Facebook, in one place.</p>
        </div>
        <details className="relative shrink-0">
          <summary className={cx(darkBtn, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            <PlusIcon className="size-4" /> Create Automation
          </summary>
          <div className="absolute end-0 z-20 mt-2 w-80 rounded-2xl border border-black/6 bg-white p-2 shadow-xl">
            <CreateLinks />
          </div>
        </details>
      </div>

      {counts.all === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/10 p-10 text-center">
          <p className="mb-2 text-[11px] font-bold tracking-wide text-primary-600 uppercase">No automations yet</p>
          <h2 className="mb-3 text-2xl leading-tight font-extrabold text-gray-900 sm:text-3xl">Let automation handle the repetitive replies.</h2>
          <p className="mx-auto mb-8 max-w-md text-sm text-gray-500">Create a comment automation for your posts or a DM auto reply for incoming messages.</p>
          <div className="mx-auto grid max-w-2xl grid-cols-1 gap-4 text-start sm:grid-cols-2">
            {[
              ["Comment Automation", "Reply to comments and send DMs automatically.", "/admin/instagram/comment-automations", "Create comment automation"],
              ["DM Auto Reply", "Reply automatically when someone DMs a matching keyword.", "/admin/instagram/dm-auto-reply/builder", "Create DM auto reply"],
            ].map(([t, d, url, cta]) => (
              <div key={t} className={cx(card, "p-5")}>
                <p className="mb-1 text-sm font-bold text-gray-900">{t}</p>
                <p className="mb-4 text-xs text-gray-500">{d}</p>
                <Link href={url} className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-gray-800">
                  {cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ["Total Automations", counts.all, null],
              ["Active", counts.active, "bg-emerald-500"],
              ["Paused", counts.paused, "bg-amber-500"],
              ["Triggered", (triggered._sum.runsCount ?? 0).toLocaleString("en-IN"), null],
            ].map(([label, value, dot]) => (
              <div key={String(label)} className={cx(card, "p-4")}>
                <div className="mb-1.5 flex items-center gap-1.5">
                  {dot && <span className={cx("size-1.5 rounded-full", String(dot))} />}
                  <p className="text-xs font-semibold text-gray-500">{label}</p>
                </div>
                <p className="text-2xl font-extrabold text-gray-900">{value}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <StatusFilterBar counts={counts} current={status} href={href} />
            <NavSelect
              name="type"
              value={type}
              base={base}
              className="rounded-2xl py-2.5 font-semibold"
              options={[
                { value: "all", label: "All Types" },
                { value: "comment", label: "Comment automations" },
                { value: "dm", label: "DM Auto Reply" },
              ]}
            />
            <SearchBox value={term} base={base} placeholder="Search by name, keyword, or reply…" className="min-w-52 flex-1" />
          </div>

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/10 p-10 text-center">
              <p className="text-sm text-gray-500">{term ? `No automations match "${term}".` : `No ${status} automations right now.`}</p>
            </div>
          ) : (
            <div className={cx(card, "overflow-hidden")}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-black/6 text-start text-[11px] font-bold tracking-wide text-gray-400 uppercase">
                      {["Automation", "Type", "Trigger", "Scope", "Status", "Triggered", "Updated", "Actions"].map((h) => (
                        <th key={h} className={cx("px-5 py-3", h === "Triggered" ? "text-center" : h === "Actions" ? "text-end" : "text-start")}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {rows.map((a) => {
                      const isPost = a.trigger === "comment" && a.mediaId !== null;
                      const thumb = a.media ? mediaPreview(a.media) : null;
                      return (
                        <tr key={a.id} className="align-top hover:bg-gray-50/60">
                          <td className="max-w-60 px-5 py-4">
                            <div className="flex items-start gap-3">
                              {isPost && (
                                <div className="size-10 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                                  {thumb && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={thumb} alt="" className="size-full object-cover" />
                                  )}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-gray-900">{a.name}</p>
                                {isPost && <p className="truncate text-xs text-gray-400">{a.media ? shortCaption(a.media.caption, 50) : "Post removed"}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <span className="inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">{a.trigger === "comment" ? "Comment" : "DM Auto Reply"}</span>
                          </td>
                          <td className="max-w-60 px-5 py-4">
                            <p className="truncate text-xs text-gray-500">{triggerLabel(a)}</p>
                          </td>
                          <td className="px-5 py-4 text-xs whitespace-nowrap text-gray-500">{a.trigger === "dm" ? "All DMs" : a.mediaId === null ? "Every post & reel" : "One post"}</td>
                          <td className="px-5 py-4">
                            <StatusPill status={a.status} />
                          </td>
                          <td className="px-5 py-4 text-center font-semibold text-gray-600">{a.runsCount}</td>
                          <td className="px-5 py-4 text-xs whitespace-nowrap text-gray-400">{ago(a.updatedAt)}</td>
                          <td className="px-5 py-4">
                            <RowActions automation={a} from={from} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CreateLinks() {
  return (
    <>
      <Link href="/admin/instagram/comment-automations" className="block rounded-xl p-3 transition-colors hover:bg-gray-50">
        <p className="text-sm font-bold text-gray-900">Comment Automation</p>
        <p className="mt-0.5 text-xs text-gray-500">Reply when people comment on your posts or reels, publicly and in DM.</p>
      </Link>
      <Link href="/admin/instagram/dm-auto-reply/builder" className="block rounded-xl p-3 transition-colors hover:bg-gray-50">
        <p className="text-sm font-bold text-gray-900">DM Auto Reply</p>
        <p className="mt-0.5 text-xs text-gray-500">Reply when someone sends a matching DM.</p>
      </Link>
    </>
  );
}
