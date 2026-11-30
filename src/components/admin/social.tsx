import Link from "next/link";
import { PhotoIcon, Squares2X2Icon } from "@heroicons/react/24/outline";
import { cx } from "@/components/ui";
import { ago } from "./time";

/** Building blocks shared by the Instagram & Facebook pages (same look as the original panel). */

export const card = "rounded-2xl border border-black/6 bg-white/80 shadow-[0_1px_2px_rgba(23,33,31,0.05)] backdrop-blur-xl";

/** Brand badge for a channel. Instagram/Facebook brand colours are not part of the shop theme. */
export function SourceIcon({ source, size = "sm" }: { source: string; size?: "sm" | "lg" }) {
  const box = size === "lg" ? "size-11 rounded-2xl" : "size-5 rounded-full";
  const glyph = size === "lg" ? "size-6" : "size-3";
  if (source === "facebook") {
    return (
      <span className={cx("inline-flex shrink-0 items-center justify-center bg-[#1877F2] text-white", box)}>
        <svg viewBox="0 0 24 24" className={glyph} fill="currentColor" aria-hidden>
          <path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v9h4v-9H16l.5-4h-3V8.9c0-.6.3-.9.5-.9z" />
        </svg>
      </span>
    );
  }
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center bg-linear-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white", box)}>
      <svg viewBox="0 0 24 24" className={glyph} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

export type AvatarContact = { name: string | null; username: string | null; profilePic: string | null; providerUserId: string };

export const contactName = (c: AvatarContact) => c.name || (c.username ? `@${c.username}` : `User ${c.providerUserId.slice(-4)}`);
export const contactHandle = (c: AvatarContact) => (c.username ? `@${c.username}` : c.name || `User ${c.providerUserId.slice(-4)}`);

function initials(c: AvatarContact) {
  const n = (c.name || c.username || "?").replace(/^@/, "");
  return n
    .split(/[\s._]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function ContactAvatar({ contact, size = "md" }: { contact: AvatarContact; size?: "sm" | "md" | "lg" }) {
  const box = size === "sm" ? "size-7 text-[10px]" : size === "lg" ? "size-16 text-lg" : "size-10 text-xs";
  if (contact.profilePic) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={contact.profilePic} alt="" loading="lazy" className={cx(box, "shrink-0 rounded-full object-cover")} />;
  }
  return <span className={cx(box, "flex shrink-0 items-center justify-center rounded-full bg-linear-to-br from-gray-100 to-gray-200 font-bold text-gray-600")}>{initials(contact)}</span>;
}

export function AvatarWithSource({ contact, source, size = "md" }: { contact: AvatarContact; source: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className="relative shrink-0">
      <ContactAvatar contact={contact} size={size} />
      <span className="absolute -end-0.5 -bottom-0.5 rounded-full ring-2 ring-white">
        <SourceIcon source={source} />
      </span>
    </span>
  );
}

export type MediaForCard = {
  id: number;
  mediaType: string | null;
  caption: string | null;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  postedAt: Date | null;
  channel: { source: string };
};

export const mediaBadge = (type: string | null) => (type === "VIDEO" || type === "REELS" ? "REEL" : type === "CAROUSEL_ALBUM" ? "CAROUSEL" : "POST");
export const mediaPreview = (m: Pick<MediaForCard, "mediaType" | "mediaUrl" | "thumbnailUrl">) => (m.mediaType === "VIDEO" || m.mediaType === "REELS" ? m.thumbnailUrl || m.mediaUrl : m.mediaUrl || m.thumbnailUrl);

/** One post / reel: Dashboard "latest posts" and Posts & Reels. */
export function MediaCard({ media, automation, from }: { media: MediaForCard; automation: { status: string; mediaId: number | null } | null; from: string }) {
  const thumb = mediaPreview(media);
  const active = automation?.status === "active";
  const viaAll = active && automation?.mediaId === null;
  const url = `/admin/instagram/automation-setup/${media.id}?from=${encodeURIComponent(from)}`;
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-black/6 bg-white/70 backdrop-blur-xl transition-shadow hover:shadow-lg hover:shadow-gray-200/60">
      <div className="relative aspect-square bg-gray-100">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-gray-300">
            <PhotoIcon className="size-10" />
          </div>
        )}
        <span className="absolute start-2.5 top-2.5 rounded-md bg-black/60 px-2 py-1 text-[10px] font-bold tracking-wide text-white uppercase backdrop-blur-sm">{mediaBadge(media.mediaType)}</span>
        <span className="absolute end-2.5 top-2.5">
          <SourceIcon source={media.channel.source} />
        </span>
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          {active ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-600 uppercase">
              <span className="size-2 rounded-full bg-current" />
              {viaAll ? "Active · All posts" : "Active"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-gray-500 uppercase">No automation</span>
          )}
          {media.postedAt && <span className="shrink-0 text-[11px] text-gray-400">{ago(media.postedAt)}</span>}
        </div>
        {media.caption?.trim() ? (
          <p className="mb-3 line-clamp-2 text-sm leading-snug text-gray-700">{media.caption}</p>
        ) : (
          <p className="mb-3 text-sm leading-snug text-gray-400 italic">No caption</p>
        )}
        <Link
          href={url}
          className={cx(
            "mt-auto inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors",
            active && !viaAll ? "bg-primary-50 text-primary-700 hover:bg-primary-100" : "bg-primary-600 text-white hover:bg-primary-700",
          )}
        >
          {active ? (viaAll ? "Customize this post" : "Edit automation") : "Set up automation"}
        </Link>
      </div>
    </div>
  );
}

/** Entry point into the "Any post or reel" automation. */
export function AllMediaBanner({ live, from }: { live: boolean; from: string }) {
  return (
    <Link
      href={`/admin/instagram/automation-setup/all?from=${encodeURIComponent(from)}`}
      className={cx(
        "group mb-4 flex items-center gap-4 rounded-2xl border px-4 py-3.5 transition-colors hover:border-primary-300",
        live ? "border-emerald-200 bg-emerald-50/60" : "border-dashed border-primary-200 bg-primary-50/40",
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary-600 shadow-sm">
        <Squares2X2Icon className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-gray-900">Any post or reel</span>
        <span className="mt-0.5 block text-xs text-gray-500">
          {live ? "One automation is live for every post, reel & carousel — including future ones." : "Set up one automation that covers every post, reel & carousel — even future ones."}
        </span>
      </span>
      <span className={cx("shrink-0 text-xs font-semibold group-hover:underline", live ? "text-emerald-700" : "text-primary-600")}>{live ? "Manage" : "Set up"}</span>
    </Link>
  );
}

/** Merchant-facing status pill: Active / Paused / Draft. */
export function StatusPill({ status }: { status: string }) {
  const tone = status === "active" ? "bg-emerald-100 text-emerald-700" : status === "paused" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-600";
  return <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase", tone)}>{status === "active" ? "Active" : status === "paused" ? "Paused" : "Draft"}</span>;
}

/** All · Active · Paused · Draft filter bar for the automation list pages. */
export function StatusFilterBar({ counts, current, href }: { counts: Record<"all" | "active" | "paused" | "draft", number>; current: string; href: (key: string) => string }) {
  const tabs = [
    ["all", "All"],
    ["active", "Active"],
    ["paused", "Paused"],
    ["draft", "Draft"],
  ] as const;
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-black/5 bg-gray-100/80 p-1">
      {tabs.map(([key, label]) => (
        <Link
          key={key}
          href={href(key)}
          className={cx("inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors", current === key ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800")}
        >
          {label}
          <span className={cx("inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold", current === key ? "bg-gray-900 text-white" : "bg-gray-200 text-gray-500")}>{counts[key]}</span>
        </Link>
      ))}
    </div>
  );
}

/** Dark "primary" call-to-action used on the automation pages. */
export const darkBtn = "inline-flex items-center gap-2 rounded-2xl bg-gray-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-gray-800";

/** Pill tabs with counts (All 3 · Active 3 · Paused 0 · Draft 0). */
export function PillTabs({ tabs, active }: { tabs: { key: string; label: string; count?: number; href: string }[]; active: string }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-black/6 bg-white p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cx("inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition", t.key === active ? "bg-white text-gray-950 shadow-sm ring-1 ring-gray-950/10" : "text-gray-600 hover:text-gray-900")}
        >
          {t.label}
          {t.count !== undefined && (
            <span className={cx("grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold", t.key === active ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500")}>{t.count}</span>
          )}
        </Link>
      ))}
    </div>
  );
}

/** "Showing 1 to 20 of 54" with Previous / Next, for the Instagram lists. */
export function Pager({ page, perPage, total, href }: { page: number; perPage: number; total: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const btn = "rounded-lg bg-white px-3 py-1.5 text-sm font-semibold shadow-sm ring-1 ring-gray-950/10 hover:bg-gray-50";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-gray-700">
        Showing <span className="font-medium">{total ? (page - 1) * perPage + 1 : 0}</span> to <span className="font-medium">{Math.min(total, page * perPage)}</span> of <span className="font-medium">{total}</span> results
      </p>
      <div className="flex gap-2">
        {page > 1 && <Link href={href(page - 1)} className={btn}>Previous</Link>}
        {page < pages && <Link href={href(page + 1)} className={btn}>Next</Link>}
      </div>
    </div>
  );
}
