import type { Metadata } from "next";
import Link from "next/link";
import { ArrowPathIcon } from "@heroicons/react/20/solid";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/modules/team/access";
import { allMediaAutomation, automationsByMediaId, connectedChannels, sourceLabel } from "@/modules/social/admin";
import { syncPosts } from "@/modules/social/admin-actions";
import { cx, PageHeader } from "@/components/ui";
import { AllMediaBanner, MediaCard, SourceIcon } from "@/components/admin/social";
import { ActButton } from "@/components/admin/social-client";

export const metadata: Metadata = { title: "Posts & Reels" };

const FILTERS = { all: "All", automated: "Automated", not_automated: "Not automated", reels: "Reels only" } as const;
type Filter = keyof typeof FILTERS;

export default async function PostsReels({ searchParams }: PageProps<"/admin/instagram/posts-reels">) {
  await requireAdmin("instagram.view");
  const sp = await searchParams;
  const filter: Filter = String(sp.filter ?? "") in FILTERS ? (String(sp.filter) as Filter) : "all";
  const source = sp.source === "instagram" || sp.source === "facebook" ? sp.source : "all";
  const limit = Math.min(240, Math.max(24, Number(sp.limit) || 24));
  const connected = await connectedChannels();

  if (!connected.length) {
    return (
      <>
      <PageHeader title="Posts & Reels" />
      <div className="mx-auto max-w-md rounded-2xl border border-black/6 bg-white/70 p-8 text-center backdrop-blur-xl">
        <p className="mb-4 text-sm text-gray-500">Your posts and reels will show up here once Instagram is connected.</p>
        <Link href="/admin/instagram/dashboard" className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700">
          Go to dashboard
        </Link>
      </div>
      </>
    );
  }

  const all = await allMediaAutomation();
  const allLive = all?.status === "active";
  const automatedIds = (await db.automation.findMany({ where: { trigger: "comment", status: "active", mediaId: { not: null } }, select: { mediaId: true } })).map((a) => a.mediaId!);
  const base: Prisma.SocialMediaWhereInput = { channelId: { in: connected.filter((c) => source === "all" || c.source === source).map((c) => c.id) } };
  const where = (f: Filter): Prisma.SocialMediaWhereInput => {
    if (f === "automated") return allLive ? base : { ...base, id: { in: automatedIds } };
    if (f === "not_automated") return allLive ? { id: -1 } : { ...base, id: { notIn: automatedIds } };
    if (f === "reels") return { ...base, mediaType: { in: ["VIDEO", "REELS"] } };
    return base;
  };
  const [items, counts] = await Promise.all([
    db.socialMedia.findMany({ where: where(filter), include: { channel: { select: { source: true } } }, orderBy: { postedAt: "desc" }, take: limit + 1 }),
    Promise.all((Object.keys(FILTERS) as Filter[]).map(async (f) => [f, await db.socialMedia.count({ where: where(f) })] as const)).then(Object.fromEntries) as Promise<Record<Filter, number>>,
  ]);
  const hasMore = items.length > limit;
  const shown = items.slice(0, limit);
  const byMedia = await automationsByMediaId(shown.map((m) => m.id));
  const qs = (p: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams(Object.entries({ filter, source, ...p }).filter(([k, v]) => v !== undefined && !(k === "filter" && v === "all") && !(k === "source" && v === "all")).map(([k, v]) => [k, String(v)]));
    return `?${q.toString()}`;
  };
  const from = `/admin/instagram/posts-reels${qs({})}`;

  return (
    <div className="mx-auto w-full pb-24">
      <PageHeader
        title="Posts & Reels"
        actions={
          <ActButton action={syncPosts} pendingText="Syncing…" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-950 shadow-sm ring-1 ring-gray-950/10 hover:bg-gray-50">
            <ArrowPathIcon className="size-5 text-gray-400" /> Sync posts
          </ActButton>
        }
      />
      <p className="mb-4 text-sm text-gray-500">Posts and reels from your connected channels. Pick one to set up its automation.</p>

      <AllMediaBanner live={allLive} from={from} />

      {(counts.all > 0 || source !== "all") && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {connected.length > 1 && (
            <>
              {(["all", ...connected.map((c) => c.source)] as string[]).map((key) => (
                <Link
                  key={key}
                  href={qs({ source: key })}
                  className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors", source === key ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200")}
                >
                  {key !== "all" && <SourceIcon source={key} />}
                  {key === "all" ? "All channels" : sourceLabel(key)}
                </Link>
              ))}
              <span className="mx-1 h-5 w-px bg-gray-200" />
            </>
          )}
          {(Object.entries(FILTERS) as [Filter, string][]).map(([key, label]) => (
            <Link
              key={key}
              href={qs({ filter: key })}
              className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors", filter === key ? "bg-primary-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200")}
            >
              {label}
              <span className={filter === key ? "text-white/70" : "text-gray-400"}>{counts[key]}</span>
            </Link>
          ))}
        </div>
      )}

      {shown.length > 0 ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {shown.map((m) => (
              <MediaCard key={m.id} media={m} automation={byMedia.get(m.id) ?? null} from={from} />
            ))}
          </div>
          {hasMore && (
            <div className="mt-8 flex justify-center">
              <Link href={qs({ limit: limit + 24 })} scroll={false} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50">
                Load more
              </Link>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-200 px-4 py-14 text-center text-sm text-gray-400">
          {counts.all > 0 ? "No posts or reels match this filter yet." : "No posts or reels synced yet. Tap “Sync posts”."}
        </div>
      )}
    </div>
  );
}
