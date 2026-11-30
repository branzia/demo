import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  BoltIcon,
  ChatBubbleLeftEllipsisIcon,
  ChatBubbleLeftRightIcon,
  ChatBubbleOvalLeftEllipsisIcon,
  EllipsisHorizontalIcon,
  InboxIcon,
  LinkIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";
import { BoltIcon as BoltSolid } from "@heroicons/react/24/solid";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { syncFromEnv } from "@/modules/social/channels";
import { allMediaAutomation, automationsByMediaId, channelHandle, channelPicture, channelProfileUrl, connectedChannels, SOURCE_LABELS } from "@/modules/social/admin";
import { syncChannel, toggleAutomations } from "@/modules/social/admin-actions";
import { appUrl } from "@/modules/notifications/mail-layout";
import { cx, PageHeader } from "@/components/ui";
import { StatTile } from "@/components/admin/stat-tile";
import { AllMediaBanner, AvatarWithSource, card, contactHandle, MediaCard, SourceIcon } from "@/components/admin/social";
import { ActButton } from "@/components/admin/social-client";
import { ago, daysAgo } from "@/components/admin/time";

export const metadata: Metadata = { title: "Instagram dashboard" };

const FROM = "/admin/instagram/dashboard";

export default async function InstagramDashboard() {
  const admin = await requireAdmin("instagram.view");
  await syncFromEnv().catch((e) => console.warn("[meta] sync from .env failed:", (e as Error).message)); // picks up a new / changed token in .env
  const [settings, connected, channelRows] = await Promise.all([getSettings(), connectedChannels(), db.socialChannel.findMany()]);
  const hasChannel = connected.length > 0;
  const canEdit = can(admin, "instagram.edit");
  const on = settings.automation_enabled;

  return (
    <div className="w-full pb-24">
      <PageHeader title="Dashboard" />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900">Welcome back, {admin.name.trim() || "there"}</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            {hasChannel
              ? `${connected.length} ${connected.length === 1 ? "channel" : "channels"} connected. Your automations run on all of them.`
              : "Instagram isn't connected yet. Once it is, comments and DMs can be answered automatically."}
          </p>
        </div>
        {hasChannel && canEdit && (
          <ActButton
            action={toggleAutomations}
            className={cx(
              "inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors",
              on ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700",
            )}
          >
            <span className={cx("relative h-5 w-9 rounded-full transition-colors", on ? "bg-emerald-500" : "bg-gray-300")}>
              <span className={cx("absolute start-0.5 top-0.5 size-4 rounded-full bg-white shadow transition-transform", on && "translate-x-4")} />
            </span>
            {on ? "Automatic replies on" : "Automatic replies paused"}
          </ActButton>
        )}
      </div>

      {hasChannel && <Stats on={on} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-6">{hasChannel ? <Connected connected={connected.map((c) => c.id)} /> : <GetStarted />}</div>

        <aside className="space-y-6">
          <section className={cx(card, "relative z-10")}>
            <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
              <h3 className="text-sm font-semibold text-gray-900">Channels</h3>
              <span className="text-xs text-gray-400">{connected.length}/2 connected</span>
            </div>
            <div className="divide-y divide-black/5">
              {(Object.keys(SOURCE_LABELS) as (keyof typeof SOURCE_LABELS)[]).map((source) => {
                const label = SOURCE_LABELS[source];
                const channel = channelRows.find((c) => c.source === source) ?? null;
                const isOn = connected.some((c) => c.source === source);
                const pic = channel && isOn ? channelPicture(channel) : null;
                const meta = (channel?.metadata ?? {}) as { followers?: number | null };
                return (
                  <div key={source}>
                    <div className="flex items-center gap-3 px-5 py-3.5">
                      <div className="relative shrink-0">
                        {pic ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={pic} alt="" loading="lazy" className="size-10 rounded-full object-cover ring-1 ring-black/5" />
                        ) : (
                          <SourceIcon source={source} size="lg" />
                        )}
                        {pic && (
                          <span className="absolute -end-0.5 -bottom-0.5 rounded-full ring-2 ring-white">
                            <SourceIcon source={source} />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        {isOn && channel ? (
                          <>
                            <p className="truncate text-sm font-semibold text-gray-900">{channelHandle(channel)}</p>
                            <p className="flex items-center gap-1.5 truncate text-xs text-gray-500">
                              <span className={cx("size-1.5 shrink-0 rounded-full", channel.lastError ? "bg-amber-500" : "bg-emerald-500")} />
                              {label}
                              {typeof meta.followers === "number" && <> · {meta.followers.toLocaleString("en-IN")} followers</>}
                            </p>
                          </>
                        ) : channel?.status === "error" ? (
                          <>
                            <p className="text-sm font-semibold text-gray-900">{label}</p>
                            <p className="text-xs text-red-600">Connection expired. Needs reconnecting</p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-semibold text-gray-900">{label}</p>
                            <p className="text-xs text-gray-500">{source === "instagram" ? "Not connected" : "Not connected (optional)"}</p>
                          </>
                        )}
                      </div>
                      {isOn && channel && (
                        <details className="relative shrink-0">
                          <summary aria-label="Channel options" className="cursor-pointer list-none rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 [&::-webkit-details-marker]:hidden">
                            <EllipsisHorizontalIcon className="size-5" />
                          </summary>
                          <div className="absolute end-0 z-20 mt-1 w-48 overflow-hidden rounded-xl border border-black/6 bg-white py-1 shadow-lg">
                            <a href={channelProfileUrl(channel)} target="_blank" rel="noopener" className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                              <ArrowTopRightOnSquareIcon className="size-4 text-gray-400" /> View on {label}
                            </a>
                            {canEdit && (
                              <ActButton action={syncChannel.bind(null, source)} pendingText="Syncing…" className="flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-gray-700 hover:bg-gray-50">
                                <ArrowPathIcon className="size-4 text-gray-400" /> Sync now
                              </ActButton>
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                    {isOn && channel?.lastError && <p className="bg-amber-50 px-5 py-2.5 text-[11px] text-amber-800">The last sync had a problem. Try “Sync now” from the menu.</p>}
                  </div>
                );
              })}
            </div>
          </section>

          {canEdit && <MetaSetup />}
        </aside>
      </div>
    </div>
  );
}

async function Stats({ on }: { on: boolean }) {
  const since = daysAgo(7);
  const [unread, conversations, live, total, replied] = await Promise.all([
    db.socialContact.aggregate({ _sum: { unreadCount: true } }),
    db.socialContact.count({ where: { lastMessageAt: { gte: since } } }),
    db.automation.count({ where: { status: "active" } }),
    db.socialComment.count({ where: { createdAt: { gte: since } } }),
    db.socialComment.count({ where: { createdAt: { gte: since }, repliedAt: { not: null } } }),
  ]);
  const u = unread._sum.unreadCount ?? 0;
  const rate = total > 0 ? Math.round((replied / total) * 100) : null;
  return (
    <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
      <StatTile label="Unread messages" icon={InboxIcon} color="indigo" value={u.toLocaleString("en-IN")} sub={u > 0 ? "Open inbox →" : "Inbox zero"} url="/admin/instagram/inbox" />
      <StatTile label="Conversations" icon={ChatBubbleLeftRightIcon} color="sky" value={conversations.toLocaleString("en-IN")} sub="Last 7 days" />
      <StatTile label="Comments replied" icon={ChatBubbleOvalLeftEllipsisIcon} color="amber" value={rate !== null ? `${rate}%` : "—"} sub={`${replied} of ${total} · last 7 days`} url="/admin/instagram/comments" />
      <StatTile label="Automations live" icon={BoltIcon} color="teal" value={live.toLocaleString("en-IN")} sub={live > 0 ? "Running now" : "None running yet"} pulse={live > 0 && on} url="/admin/instagram/automations" />
    </div>
  );
}

function GetStarted() {
  const steps = [
    ["Connect Instagram", "Add your Instagram business account token to .env.", LinkIcon],
    ["Pick a post", "Choose a post or reel people comment on.", PhotoIcon],
    ["Set a keyword reply", "Comment “price” → we DM the details.", BoltIcon],
  ] as const;
  return (
    <section className={cx(card, "overflow-hidden")}>
      <div className="bg-linear-to-br from-primary-50 to-white px-6 py-8 sm:px-8">
        <p className="text-xs font-semibold tracking-wide text-primary-700 uppercase">Get started</p>
        <h3 className="mt-1 text-xl font-semibold text-gray-900">Turn comments into conversations, automatically</h3>
        <p className="mt-1 max-w-xl text-sm text-gray-600">Three steps and your posts start replying to customers for you.</p>
      </div>
      <ol className="grid grid-cols-1 divide-y divide-black/6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {steps.map(([title, body, Icon], i) => (
          <li key={title} className="flex gap-3 px-6 py-5">
            <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg", i === 0 ? "bg-primary-600 text-white" : "bg-gray-100 text-gray-500")}>
              <Icon className="size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-gray-900">
                {i + 1}. {title}
              </p>
              <p className="text-xs text-gray-500">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

async function Connected({ connected }: { connected: number[] }) {
  const [live, latest, all, messages, comments] = await Promise.all([
    db.automation.count({ where: { status: "active" } }),
    db.socialMedia.findMany({ where: { channelId: { in: connected } }, include: { channel: { select: { source: true } } }, orderBy: { postedAt: "desc" }, take: 4 }),
    allMediaAutomation(),
    db.socialMessage.findMany({ where: { direction: "in" }, include: { contact: { include: { channel: { select: { source: true } } } } }, orderBy: { id: "desc" }, take: 6 }),
    db.socialComment.findMany({ where: { contactId: { not: null } }, include: { contact: true, channel: { select: { source: true } } }, orderBy: { id: "desc" }, take: 6 }),
  ]);
  const byMedia = await automationsByMediaId(latest.map((m) => m.id));
  const activity = [
    ...messages.map((m) => ({ key: `m${m.id}`, type: "dm" as const, contact: m.contact, source: m.contact.channel.source, text: m.text, at: m.createdAt, attention: m.contact.unreadCount > 0 })),
    ...comments.filter((c) => c.contact).map((c) => ({ key: `c${c.id}`, type: "comment" as const, contact: c.contact!, source: c.channel.source, text: c.text, at: c.createdAt, attention: c.status === "new" })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 6);

  return (
    <>
      {live === 0 && (
        <section className="flex flex-col gap-4 rounded-2xl border border-primary-200/70 bg-linear-to-r from-primary-50 to-white p-5 sm:flex-row sm:items-center">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
            <BoltSolid className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-gray-900">Launch your first automation</p>
            <p className="mt-0.5 text-sm text-gray-600">Reply to every comment and DM the details, even while you sleep. Pick a post below, or cover all posts at once.</p>
          </div>
          <Link href="/admin/instagram/comment-automations" className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700">
            Create automation <ArrowRightIcon className="size-4" />
          </Link>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h3 className="text-base font-semibold text-gray-900">Your latest posts</h3>
            <p className="text-xs text-gray-500">Attach an automation so every comment gets an answer</p>
          </div>
          <Link href="/admin/instagram/posts-reels" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700">
            All posts <ArrowRightIcon className="size-4" />
          </Link>
        </div>
        <AllMediaBanner live={all?.status === "active"} from={FROM} />
        {latest.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {latest.map((m) => (
              <MediaCard key={m.id} media={m} automation={byMedia.get(m.id) ?? null} from={FROM} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center">
            <PhotoIcon className="mx-auto size-7 text-gray-300" />
            <p className="mt-2 text-sm font-medium text-gray-700">No posts yet</p>
            <p className="text-xs text-gray-400">Posts and reels appear here after the next sync (hourly, or “Sync now” on the right).</p>
          </div>
        )}
      </section>

      <section className={cx(card, "overflow-hidden")}>
        <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-gray-900">Recent activity</h3>
            <p className="text-xs text-gray-500">Latest DMs and comments from customers</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
            </span>
            Live
          </span>
        </div>
        {activity.length ? (
          activity.map((e) => (
            <Link
              key={e.key}
              href={e.type === "dm" ? `/admin/instagram/inbox?contact=${e.contact.id}` : "/admin/instagram/comments"}
              className="flex items-start gap-3 border-b border-black/5 px-5 py-3.5 transition-colors last:border-0 hover:bg-gray-50/80"
            >
              <AvatarWithSource contact={e.contact} source={e.source} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-gray-900">
                  <span className="font-semibold">{contactHandle(e.contact)}</span> <span className="text-gray-500">{e.type === "dm" ? "sent a message" : "commented"}</span>
                </p>
                <p className="truncate text-sm text-gray-500">{e.text}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="text-[11px] whitespace-nowrap text-gray-400">{ago(e.at)}</span>
                {e.attention && <span className="size-2 rounded-full bg-primary-600" title="Needs attention" />}
              </div>
            </Link>
          ))
        ) : (
          <div className="px-5 py-12 text-center">
            <ChatBubbleLeftEllipsisIcon className="mx-auto size-7 text-gray-300" />
            <p className="mt-2 text-sm font-medium text-gray-700">Quiet so far</p>
            <p className="text-xs text-gray-400">DMs and comments show up here the moment a customer reaches out.</p>
          </div>
        )}
      </section>
    </>
  );
}

/** Every URL the Meta app dashboard asks for, ready to copy. */
function MetaSetup() {
  const base = appUrl();
  const rows = [
    ["Instagram webhook", `${base}/api/webhooks/meta/instagram`],
    ["Facebook webhook", `${base}/api/webhooks/meta/facebook`],
    ["Deauthorize callback", `${base}/api/meta/instagram/deauthorize`],
    ["Data deletion callback", `${base}/api/meta/instagram/data-deletion`],
    ["Data deletion page", `${base}/data-deletion`],
    ["Privacy policy", `${base}/policy/privacy`],
  ];
  return (
    <section className={cx(card, "p-5")}>
      <h3 className="text-sm font-semibold text-gray-900">Meta app setup</h3>
      <p className="mt-0.5 text-xs text-gray-500">
        Paste these into your Meta app. The webhook verify token is <code className="rounded bg-gray-100 px-1 font-mono">META_WEBHOOK_VERIFY_TOKEN</code> from .env. For the Facebook app use{" "}
        <code className="rounded bg-gray-100 px-1 font-mono">/facebook/</code> in the callback URLs.
      </p>
      <dl className="mt-3 space-y-2.5">
        {rows.map(([label, url]) => (
          <div key={label}>
            <dt className="text-[11px] font-semibold text-gray-500">{label}</dt>
            <dd className="mt-0.5 rounded-lg bg-gray-50 px-2.5 py-1.5 font-mono text-[11px] break-all text-gray-700 select-all">{url}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
