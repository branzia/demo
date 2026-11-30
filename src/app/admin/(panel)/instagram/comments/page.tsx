import type { Metadata } from "next";
import Link from "next/link";
import { BoltIcon, CheckIcon, EyeSlashIcon, PaperAirplaneIcon, PlayIcon } from "@heroicons/react/20/solid";
import { ChatBubbleLeftRightIcon, ChatBubbleOvalLeftEllipsisIcon, CheckBadgeIcon, MagnifyingGlassIcon, PhotoIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { can, requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { anyChannel, connectedChannels, shortCaption, sourceLabel } from "@/modules/social/admin";
import { cx, PageHeader } from "@/components/ui";
import { ContactAvatar, contactHandle, mediaPreview, Pager, SourceIcon } from "@/components/admin/social";
import { NavSelect, SearchBox } from "@/components/admin/social-client";
import { ago } from "@/components/admin/time";
import { CommentActions, ProtectionPanel } from "./comment-client";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Comments" };

const TABS = { all: "All", needs_reply: "Needs reply", automated: "Automated", replied: "Replied", hidden: "Hidden" } as const;
type Tab = keyof typeof TABS;
const PER_PAGE = 20;
const surface = "rounded-2xl border border-black/6 bg-white/80 backdrop-blur-xl";

export default async function CommentsPage({ searchParams }: PageProps<"/admin/instagram/comments">) {
  const admin = await requireAdmin("instagram.view");
  const sp = await searchParams;
  const s = await getSettings();
  const words = s.protection_words.split(/[\n,]+/).map((w) => w.trim()).filter(Boolean);
  const canEdit = can(admin, "instagram.edit");
  const header = (
    <PageHeader title="Comments" actions={<ProtectionPanel enabled={s.protection_enabled} hideLinks={s.protection_hide_links} words={words} canEdit={canEdit} trigger="header" />} />
  );

  if (!(await anyChannel())) {
    return (
      <>
        {header}
        <div className={cx(surface, "px-6 py-16 text-center")}>
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
            <ChatBubbleOvalLeftEllipsisIcon className="size-7" />
          </div>
          <p className="text-base font-semibold text-gray-900">Connect Instagram to see comments</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">Comments on your posts will show up here once Instagram is connected, ready to reply to.</p>
        </div>
      </>
    );
  }

  const tab: Tab = String(sp.tab ?? "") in TABS ? (String(sp.tab) as Tab) : "all";
  const source = sp.source === "instagram" || sp.source === "facebook" ? sp.source : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const mediaFilter = typeof sp.media === "string" ? sp.media : "";
  const sort = sp.sort === "oldest" ? "oldest" : "newest";
  const page = Math.max(1, Number(sp.page) || 1);

  const automatedIds = (await db.automationRun.findMany({ where: { triggerType: "comment", status: "done", automationId: { not: null } }, select: { triggerId: true } })).map((r) => r.triggerId);
  const automatedSet = new Set(automatedIds);
  const base: Prisma.SocialCommentWhereInput = {
    ...(source !== "all" && { channel: { source } }),
    ...(mediaFilter && { providerMediaId: mediaFilter }),
    ...(q && { OR: [{ text: like(q) }, { fromName: like(q) }] }),
  };
  const forTab = (t: Tab): Prisma.SocialCommentWhereInput => {
    if (t === "needs_reply") return { ...base, status: "new" };
    if (t === "automated") return { ...base, status: "replied", providerCommentId: { in: automatedIds } };
    if (t === "replied") return { ...base, status: "replied", providerCommentId: { notIn: automatedIds } };
    if (t === "hidden") return { ...base, status: "hidden" };
    return { ...base, status: { not: "deleted" } };
  };

  const [comments, countList, connected, mediaWithComments] = await Promise.all([
    db.socialComment.findMany({
      where: forTab(tab),
      include: { contact: true, channel: { select: { source: true } } },
      orderBy: { createdAt: sort === "oldest" ? "asc" : "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    Promise.all((Object.keys(TABS) as Tab[]).map((t) => db.socialComment.count({ where: forTab(t) }))),
    connectedChannels(),
    db.socialComment.groupBy({ by: ["providerMediaId"], where: { providerMediaId: { not: null } }, _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries((Object.keys(TABS) as Tab[]).map((t, i) => [t, countList[i]])) as Record<Tab, number>;
  const mediaRows = await db.socialMedia.findMany({
    where: { providerMediaId: { in: [...mediaWithComments.map((m) => m.providerMediaId!), ...comments.map((c) => c.providerMediaId).filter((x): x is string => Boolean(x))] } },
    orderBy: { postedAt: "desc" },
  });
  const mediaById = new Map(mediaRows.map((m) => [m.providerMediaId, m]));
  const commentCount = new Map(mediaWithComments.map((m) => [m.providerMediaId, m._count._all]));

  const answered = counts.automated + counts.replied;
  const total = answered + counts.needs_reply;
  const rate = total > 0 ? Math.round((answered / total) * 100) : null;
  const filtered = Boolean(q || mediaFilter || source !== "all");
  const keep = { tab: tab === "all" ? undefined : tab, source: source === "all" ? undefined : source, q: q || undefined, media: mediaFilter || undefined, sort: sort === "newest" ? undefined : sort };
  const href = (p: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...keep, ...p }).filter(([, v]) => v) as [string, string][]).toString()}`;
  const canDelete = can(admin, "instagram.delete");

  return (
    <div className="w-full pb-24">
      {header}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <section className={cx(surface, "overflow-hidden shadow-[0_1px_2px_rgba(23,33,31,0.05)]")}>
          <div className="flex flex-col gap-3 border-b border-black/6 px-4 pt-3 sm:flex-row sm:items-end sm:justify-between sm:px-5">
            <nav className="-mb-px flex gap-5 overflow-x-auto" aria-label="Comment status">
              {(Object.entries(TABS) as [Tab, string][]).map(([key, label]) => {
                const active = tab === key;
                const hot = key === "needs_reply" && counts[key] > 0;
                return (
                  <Link
                    key={key}
                    href={href({ tab: key === "all" ? undefined : key, page: undefined })}
                    className={cx(
                      "inline-flex shrink-0 items-center gap-2 border-b-2 pt-1 pb-3 text-sm font-semibold transition-colors",
                      active ? "border-primary-600 text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800",
                    )}
                  >
                    {label}
                    <span
                      className={cx(
                        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                        hot ? "bg-rose-500 text-white" : active ? "bg-primary-50 text-primary-700" : "bg-gray-100 text-gray-500",
                      )}
                    >
                      {counts[key]}
                    </span>
                  </Link>
                );
              })}
            </nav>
            {connected.length > 1 && (
              <div className="mb-3 inline-flex shrink-0 self-start rounded-xl bg-gray-100 p-1 sm:self-auto">
                {["all", "instagram", "facebook"].map((k) => (
                  <Link
                    key={k}
                    href={href({ source: k === "all" ? undefined : k, page: undefined })}
                    className={cx("inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition", source === k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800")}
                  >
                    {k !== "all" && <SourceIcon source={k} />}
                    {k === "all" ? "All" : sourceLabel(k)}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-black/6 bg-gray-50/60 px-4 py-3 sm:px-5">
            <SearchBox value={q} base={keep} placeholder="Search comments or people…" className="min-w-48 flex-1" />
            {mediaRows.length > 0 && (
              <NavSelect
                name="media"
                value={mediaFilter}
                base={{ ...keep, page: undefined }}
                className="min-w-0 shrink sm:w-56"
                options={[
                  { value: "", label: "All posts & reels" },
                  ...mediaRows.filter((m) => commentCount.has(m.providerMediaId)).slice(0, 50).map((m) => ({ value: m.providerMediaId, label: `${shortCaption(m.caption, 30)} (${commentCount.get(m.providerMediaId)})` })),
                ]}
              />
            )}
            <NavSelect
              name="sort"
              value={sort}
              base={{ ...keep, page: undefined }}
              className="shrink-0 sm:w-36"
              options={[
                { value: "newest", label: "Newest first" },
                { value: "oldest", label: "Oldest first" },
              ]}
            />
          </div>

          {comments.length === 0 ? (
            <div className="px-6 py-20 text-center">
              <div className={cx("mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl", tab === "needs_reply" && !filtered ? "bg-emerald-50 text-emerald-600" : "bg-gray-100 text-gray-400")}>
                {filtered ? <MagnifyingGlassIcon className="size-7" /> : tab === "needs_reply" ? <CheckBadgeIcon className="size-7" /> : <ChatBubbleLeftRightIcon className="size-7" />}
              </div>
              <p className="text-base font-semibold text-gray-900">{filtered ? "Nothing matches" : tab === "needs_reply" ? "All caught up" : "No comments here yet"}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">
                {filtered ? "Try another search, post or channel." : tab === "needs_reply" ? "Every comment has an answer. Nice." : "New comments on your posts appear here the moment they arrive."}
              </p>
              {filtered ? (
                <Link href="?" className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                  Clear filters
                </Link>
              ) : (
                counts.all === 0 && (
                  <Link href="/admin/instagram/comment-automations" className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
                    <BoltIcon className="size-4" /> Set up comment auto-replies
                  </Link>
                )
              )}
            </div>
          ) : (
            <>
              <ul className="divide-y divide-black/6">
                {comments.map((c) => {
                  const needsReply = c.status === "new";
                  const hidden = c.status === "hidden";
                  const isAuto = c.status === "replied" && automatedSet.has(c.providerCommentId);
                  const media = c.providerMediaId ? mediaById.get(c.providerMediaId) : undefined;
                  const thumb = media ? mediaPreview(media) : null;
                  const isVideo = media?.mediaType === "VIDEO" || media?.mediaType === "REELS";
                  const Thumb = media?.permalink ? "a" : "div";
                  return (
                    <li key={c.id} className="relative flex gap-3 px-4 py-4 transition-colors hover:bg-gray-50/70 sm:gap-4 sm:px-5">
                      {needsReply && <span className="absolute inset-y-3 start-0 w-0.5 rounded-e bg-rose-500" aria-hidden />}
                      <div className="relative size-10 shrink-0">
                        {c.contact ? <ContactAvatar contact={c.contact} /> : <div className="flex size-10 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-500">?</div>}
                        <span className="absolute -end-0.5 -bottom-0.5 rounded-full ring-2 ring-white">
                          <SourceIcon source={c.channel.source} />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="truncate text-sm font-semibold text-gray-900">{c.contact ? contactHandle(c.contact) : c.fromName || "Unknown"}</span>
                          <span className="text-xs text-gray-400" title={c.createdAt.toLocaleString("en-IN")}>
                            {ago(c.createdAt)}
                          </span>
                          {hidden ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">
                              <EyeSlashIcon className="size-3" /> Hidden
                            </span>
                          ) : needsReply ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">
                              <span className="size-1.5 rounded-full bg-rose-500" /> Needs reply
                            </span>
                          ) : c.status === "ignored" ? (
                            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-500">Marked done</span>
                          ) : null}
                          {c.dmSent && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700">
                              <PaperAirplaneIcon className="size-3" /> DM sent
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[15px] leading-relaxed break-words whitespace-pre-line text-gray-800">{c.text}</p>
                        {c.replyText && (
                          <div className={cx("mt-3 flex gap-2.5 border-s-2 ps-3", isAuto ? "border-amber-300" : "border-primary-300")}>
                            <div className="min-w-0">
                              <p className={cx("flex items-center gap-1 text-xs font-semibold", isAuto ? "text-amber-700" : "text-primary-700")}>
                                {isAuto ? <BoltIcon className="size-3.5" /> : <CheckIcon className="size-3.5" />}
                                {isAuto ? "Auto-reply" : "Replied by you"}
                                {c.repliedAt && <span className="font-normal text-gray-400">· {ago(c.repliedAt)}</span>}
                              </p>
                              <p className="mt-0.5 text-sm break-words whitespace-pre-line text-gray-600">{c.replyText}</p>
                            </div>
                          </div>
                        )}
                        {hidden && <p className="mt-2 text-xs text-amber-700">Hidden from the public. Restore it if you want to reply.</p>}
                        <CommentActions id={c.id} status={c.status} contactId={c.contactId} isVideo={isVideo} canDelete={canDelete} />
                      </div>
                      <Thumb
                        {...(media?.permalink ? { href: media.permalink, target: "_blank", rel: "noopener" } : {})}
                        title={media ? shortCaption(media.caption, 80) : "Post"}
                        className="group relative size-14 shrink-0 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-black/5"
                      >
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={thumb} alt="" loading="lazy" className="size-full object-cover transition-transform group-hover:scale-105" />
                        ) : (
                          <div className="flex size-full items-center justify-center text-gray-300">
                            <PhotoIcon className="size-5" />
                          </div>
                        )}
                        {isVideo && (
                          <span className="absolute end-1 top-1 rounded bg-black/55 p-0.5 text-white">
                            <PlayIcon className="size-2.5" />
                          </span>
                        )}
                      </Thumb>
                    </li>
                  );
                })}
              </ul>
              {counts[tab] > PER_PAGE && (
                <div className="border-t border-black/6 px-4 py-3 sm:px-5">
                  <Pager page={page} perPage={PER_PAGE} total={counts[tab]} href={(p) => href({ page: String(p) })} />
                </div>
              )}
            </>
          )}
        </section>

        <aside className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:sticky xl:top-20 xl:grid-cols-1">
          <div className={cx(surface, "p-5")}>
            <p className="text-xs font-semibold tracking-wide text-gray-400 uppercase">Overview</p>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-gray-900 tabular-nums">{rate !== null ? `${rate}%` : "—"}</p>
                <p className="text-xs text-gray-500">of comments answered</p>
              </div>
              {counts.needs_reply > 0 && (
                <Link href={href({ tab: "needs_reply", page: undefined })} className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                  {counts.needs_reply} waiting →
                </Link>
              )}
            </div>
            {total > 0 && (
              <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-gray-100">
                <div className="bg-amber-400" style={{ width: `${(counts.automated / total) * 100}%` }} />
                <div className="bg-primary-500" style={{ width: `${(counts.replied / total) * 100}%` }} />
                <div className="bg-rose-400" style={{ width: `${(counts.needs_reply / total) * 100}%` }} />
              </div>
            )}
            <dl className="mt-4 space-y-2 text-sm">
              {(
                [
                  ["Automated", "bg-amber-400", counts.automated],
                  ["Replied by you", "bg-primary-500", counts.replied],
                  ["Needs reply", "bg-rose-400", counts.needs_reply],
                  ["Hidden", "bg-gray-300", counts.hidden],
                ] as const
              ).map(([l, dot, n]) => (
                <div key={l} className="flex items-center justify-between">
                  <dt className="flex items-center gap-2 text-gray-600">
                    <span className={cx("size-2 rounded-full", dot)} />
                    {l}
                  </dt>
                  <dd className="font-semibold text-gray-900 tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className={cx(surface, "p-5")}>
            <div className="flex items-start gap-3">
              <div className={cx("flex size-9 shrink-0 items-center justify-center rounded-xl", s.protection_enabled ? "bg-emerald-50 text-emerald-600" : "bg-gray-100 text-gray-400")}>
                <ShieldCheckIcon className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900">Comment Protection</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {s.protection_enabled
                    ? `On · hides comments matching ${words.length} ${words.length === 1 ? "word" : "words"}${s.protection_hide_links ? " and links" : ""}`
                    : "Off · auto-hide spam and abuse using your own blocklist"}
                </p>
              </div>
            </div>
            <ProtectionPanel enabled={s.protection_enabled} hideLinks={s.protection_hide_links} words={words} canEdit={canEdit} trigger="rail" />
          </div>
        </aside>
      </div>
    </div>
  );
}
