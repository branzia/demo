import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { db } from "@/lib/db";
import type { AutomationRule } from "@/generated/prisma/client";
import { requireAdmin } from "@/modules/team/access";
import { allMediaAutomation, shortCaption } from "@/modules/social/admin";
import { cx } from "@/components/ui";
import { card, mediaPreview, SourceIcon, StatusPill } from "@/components/admin/social";
import { RowActions } from "@/components/admin/social-rows";

export const metadata: Metadata = { title: "Comment Automations" };

const FROM = "/admin/instagram/comment-automations";
const dashed = "inline-flex items-center gap-2 rounded-2xl border border-dashed border-black/15 px-4 py-3 text-sm font-semibold text-gray-600 transition-colors hover:border-primary-400 hover:text-primary-600";

function ruleSummary(rules: AutomationRule[]) {
  const names = rules.map((r) => r.name).filter(Boolean).slice(0, 4).join(", ");
  return `${rules.length} ${rules.length === 1 ? "rule" : "rules"} · ${names || "no rules yet"}`;
}

export default async function CommentAutomations() {
  await requireAdmin("instagram.edit");
  const [all, posts] = await Promise.all([
    allMediaAutomation(),
    db.automation.findMany({
      where: { trigger: "comment", mediaId: { not: null } },
      include: { rules: { orderBy: { position: "asc" } }, media: { include: { channel: { select: { source: true } } } } },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  posts.sort((a, b) => Number(b.status === "active") - Number(a.status === "active"));
  const pickPost = "/admin/instagram/posts-reels?filter=not_automated";

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-1 text-xs text-gray-400">
          <Link href="/admin/instagram/automations" className="hover:text-gray-600">
            Automations
          </Link>
          <span className="mx-1">/</span> Comment Automations
        </p>
        <h1 className="text-2xl font-extrabold text-gray-900">Comment Automations</h1>
        <p className="mt-1 max-w-xl text-sm text-gray-500">Auto-reply to comments: one automation for all your posts, plus automations for individual posts that take priority over it.</p>
      </div>

      <div>
        <h2 className="mb-1 text-base font-bold text-gray-900">Any post or reel</h2>
        <p className="mb-3 max-w-xl text-xs text-gray-500">If a post has its own automation below and one of its rules matches, that one is used instead.</p>
        {all ? (
          <div className={cx(card, "flex flex-wrap items-start justify-between gap-4 p-4")}>
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center gap-2">
                <p className="text-sm font-bold text-gray-900">{all.name}</p>
                <StatusPill status={all.status} />
              </div>
              <p className="text-xs text-gray-500">
                {ruleSummary(all.rules)} · triggered {all.runsCount} times
              </p>
            </div>
            <RowActions automation={all} from={FROM} />
          </div>
        ) : (
          <>
            <Link href={`/admin/instagram/automation-setup/all?from=${encodeURIComponent(FROM)}`} className={dashed}>
              <PlusIcon className="size-4" /> Add an automation for every post
            </Link>
            <p className="mt-2 text-[11px] text-gray-400">One account-wide automation, with as many rules inside it as you like.</p>
          </>
        )}
      </div>

      <div>
        <h2 className="mb-1 text-base font-bold text-gray-900">Automations on specific posts</h2>
        <p className="mb-3 max-w-xl text-xs text-gray-500">Attach rules to one post or reel. They override the account-wide automation whenever they match.</p>
        {posts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/10 p-8 text-center">
            <p className="mb-3 text-sm text-gray-500">No post-specific automations yet.</p>
            <Link href={pickPost} className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-gray-800">
              <PlusIcon className="size-4" /> Pick a post
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {posts.map((a) => {
                const thumb = a.media ? mediaPreview(a.media) : null;
                return (
                  <div key={a.id} className={cx(card, "flex flex-wrap items-start gap-4 p-4")}>
                    <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                      {thumb && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt="" className="size-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <SourceIcon source={a.media?.channel.source ?? "instagram"} />
                        <StatusPill status={a.status} />
                      </div>
                      <p className="mb-1 truncate text-sm text-gray-700">{a.media ? shortCaption(a.media.caption, 80) : "Post removed"}</p>
                      <p className="truncate text-xs text-gray-500">{ruleSummary(a.rules)}</p>
                    </div>
                    <RowActions automation={a} from={FROM} />
                  </div>
                );
              })}
            </div>
            <Link href={pickPost} className={cx(dashed, "mt-3")}>
              <PlusIcon className="size-4" /> Add an automation to another post
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
