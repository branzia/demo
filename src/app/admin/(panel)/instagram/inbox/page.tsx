import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUturnLeftIcon, BarsArrowDownIcon, BarsArrowUpIcon, BoltIcon, CheckIcon, PauseCircleIcon, StarIcon as StarSolid } from "@heroicons/react/20/solid";
import { ChatBubbleLeftRightIcon, FunnelIcon, InboxIcon, StarIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import type { Prisma, SocialMessage } from "@/generated/prisma/client";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { formatInr } from "@/modules/catalog/pricing";
import { ORDER_STATUS } from "@/modules/orders/status";
import { botPaused, canReply, markRead } from "@/modules/social/inbox";
import { anyChannel, asList, connectedChannels, sourceLabel } from "@/modules/social/admin";
import { toggleDone, toggleStar } from "@/modules/social/admin-actions";
import { cx } from "@/components/ui";
import { ContactAvatar, contactHandle, contactName, SourceIcon } from "@/components/admin/social";
import { ActButton, SearchBox } from "@/components/admin/social-client";
import { ago, until } from "@/components/admin/time";
import { BackToList, BotToggle, Composer, DetailsToggle, InboxShell, NoteEditor, PhoneForm, ShowThread, TagEditor, ThreadScroll } from "./inbox-client";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Inbox" };

const FILTERS = { all: "All", unread: "Unread", starred: "Starred", done: "Done" } as const;
type Filter = keyof typeof FILTERS;
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const date = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dateTime = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);

function dayLabel(key: string) {
  const today = ymd(new Date());
  const yesterday = ymd(new Date(Date.now() - 86_400_000));
  return key === today ? "Today" : key === yesterday ? "Yesterday" : day.format(new Date(`${key}T12:00:00+05:30`));
}

type Card = { title: string; subtitle?: string | null; imageUrl?: string | null; buttons?: { title: string; url?: string }[] };

export default async function InboxPage({ searchParams }: PageProps<"/admin/instagram/inbox">) {
  await requireAdmin("instagram.view");
  const sp = await searchParams;

  if (!(await anyChannel())) {
    return (
      <div className="mx-auto max-w-md rounded-2xl bg-white p-10 text-center shadow-sm ring-1 ring-gray-950/5">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
          <ChatBubbleLeftRightIcon className="size-6" />
        </div>
        <h2 className="text-base font-semibold text-gray-950">Your inbox is waiting</h2>
        <p className="mt-1 text-sm text-gray-500">Your DMs will show up here once Instagram is connected.</p>
      </div>
    );
  }

  const filter: Filter = String(sp.filter ?? "") in FILTERS ? (String(sp.filter) as Filter) : "all";
  const source = sp.source === "instagram" || sp.source === "facebook" ? sp.source : "all";
  const sort = sp.sort === "oldest" ? "oldest" : "newest";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const limit = Math.min(400, Math.max(40, Number(sp.limit) || 40));
  const selectedId = Number(sp.contact) || null;

  const base: Prisma.SocialContactWhereInput = { lastMessageAt: { not: null } };
  const byFilter: Record<Filter, Prisma.SocialContactWhereInput> = { all: base, unread: { ...base, unreadCount: { gt: 0 } }, starred: { ...base, isStarred: true }, done: { ...base, isDone: true } };
  const where: Prisma.SocialContactWhereInput = {
    ...byFilter[filter],
    ...(source !== "all" && { channel: { source } }),
    ...(q && { OR: [{ name: like(q) }, { username: like(q) }, { phone: like(q) }] }),
  };

  let selected = selectedId ? await db.socialContact.findUnique({ where: { id: selectedId }, include: { channel: true, customer: true } }) : null;
  if (selected?.unreadCount) {
    await markRead(selected);
    selected = { ...selected, unreadCount: 0 };
  }

  const [contacts, countList, connected, settings, messages, orders, products, commentCount] = await Promise.all([
    db.socialContact.findMany({ where, include: { channel: { select: { source: true } } }, orderBy: { lastMessageAt: sort === "oldest" ? "asc" : "desc" }, take: limit }),
    Promise.all((Object.keys(FILTERS) as Filter[]).map((f) => db.socialContact.count({ where: byFilter[f] }))),
    connectedChannels(),
    getSettings(),
    selected ? db.socialMessage.findMany({ where: { contactId: selected.id }, orderBy: { id: "desc" }, take: 150 }).then((m) => m.reverse()) : Promise.resolve([] as SocialMessage[]),
    selected?.customerId ? db.order.findMany({ where: { customerId: selected.customerId }, orderBy: { id: "desc" }, take: 5, select: { id: true, number: true, total: true, status: true } }) : Promise.resolve([]),
    db.product.findMany({ where: { isAvailable: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    selected ? db.socialComment.count({ where: { contactId: selected.id } }) : Promise.resolve(0),
  ]);
  const counts = Object.fromEntries((Object.keys(FILTERS) as Filter[]).map((f, i) => [f, countList[i]])) as Record<Filter, number>;
  const keep = { filter: filter === "all" ? undefined : filter, source: source === "all" ? undefined : source, sort: sort === "newest" ? undefined : sort, q: q || undefined, contact: selectedId ? String(selectedId) : undefined };
  const href = (p: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...keep, ...p }).filter(([, v]) => v) as [string, string][]).toString()}`;

  const groups: [string, SocialMessage[]][] = [];
  for (const m of messages) {
    const k = ymd(m.createdAt);
    const last = groups[groups.length - 1];
    if (last?.[0] === k) last[1].push(m);
    else groups.push([k, [m]]);
  }
  const pauseHours = Number(settings.bot_pause_hours) || 12;
  const paused = selected ? botPaused(selected) : false;

  const list = (
    <>
      <div className="space-y-3 border-b border-gray-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-gray-950">
            Conversations <span className="ms-1 font-normal text-gray-400">{counts.all}</span>
          </h2>
          <div className="flex items-center gap-1">
            {connected.length > 1 && (
              <div className="flex items-center rounded-lg bg-gray-100 p-0.5">
                {["all", "instagram", "facebook"].map((k) => (
                  <Link
                    key={k}
                    href={href({ source: k === "all" ? undefined : k })}
                    title={k === "all" ? "All channels" : sourceLabel(k)}
                    className={cx(
                      "flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold transition",
                      source === k ? "bg-white text-gray-950 shadow-sm" : "text-gray-500 hover:text-gray-700",
                      k !== "all" && source !== k && "opacity-60 grayscale hover:opacity-100 hover:grayscale-0",
                    )}
                  >
                    {k === "all" ? "All" : <SourceIcon source={k} />}
                  </Link>
                ))}
              </div>
            )}
            <Link
              href={href({ sort: sort === "newest" ? "oldest" : undefined })}
              title={sort === "newest" ? "Newest first" : "Oldest first"}
              className="flex size-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-700"
            >
              {sort === "newest" ? <BarsArrowDownIcon className="size-4" /> : <BarsArrowUpIcon className="size-4" />}
            </Link>
          </div>
        </div>
        <SearchBox value={q} base={keep} placeholder="Search by name, username or phone" />
        <div className="flex gap-1">
          {(Object.entries(FILTERS) as [Filter, string][]).map(([k, label]) => (
            <Link
              key={k}
              href={href({ filter: k === "all" ? undefined : k })}
              className={cx("flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition", filter === k ? "bg-primary-600 text-white shadow-sm" : "text-gray-600 hover:bg-gray-100")}
            >
              {label}
              <span className={cx("rounded-full px-1.5 text-[10px] leading-4", filter === k ? "bg-white/20" : "bg-gray-100 text-gray-500")}>{counts[k]}</span>
            </Link>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {contacts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-8 py-12 text-center">
            {counts.all === 0 ? (
              <>
                <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
                  <InboxIcon className="size-5" />
                </div>
                <p className="text-sm font-semibold text-gray-950">No messages yet</p>
                <p className="mt-1 text-xs text-gray-500">When someone DMs you on Instagram, it shows up here.</p>
              </>
            ) : (
              <>
                <FunnelIcon className="mb-2 size-5 text-gray-300" />
                <p className="text-sm font-medium text-gray-700">Nothing matches</p>
                <p className="mt-1 text-xs text-gray-500">Try another filter or search.</p>
              </>
            )}
          </div>
        ) : (
          contacts.map((c) => {
            const on = selected?.id === c.id;
            const unread = c.unreadCount > 0 && !on;
            return (
              <ShowThread key={c.id}>
                <Link href={href({ contact: String(c.id) })} scroll={false} className={cx("relative flex w-full items-center gap-3 px-4 py-3 text-start transition", on ? "bg-primary-50" : "hover:bg-gray-50")}>
                  {on && <span className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-primary-600" />}
                  <span className="relative shrink-0">
                    <ContactAvatar contact={c} />
                    <span className="absolute -end-0.5 -bottom-0.5 rounded-full bg-white p-px">
                      <SourceIcon source={c.channel.source} />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cx("flex min-w-0 items-center gap-1 truncate text-sm", unread ? "font-semibold text-gray-950" : "font-medium text-gray-800")}>
                        <span className="truncate">{contactHandle(c)}</span>
                        {c.isStarred && <StarSolid className="size-3.5 shrink-0 text-amber-400" />}
                        {botPaused(c) && <PauseCircleIcon className="size-3.5 shrink-0 text-blue-500" aria-label="Bot paused" />}
                      </span>
                      <span className={cx("shrink-0 text-[11px]", unread ? "font-semibold text-primary-600" : "text-gray-400")}>{c.lastMessageAt ? ago(c.lastMessageAt) : ""}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className={cx("truncate text-[13px]", unread ? "text-gray-700" : "text-gray-500")}>{c.lastMessagePreview}</span>
                      {unread && <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary-600 px-1.5 text-[10px] font-bold text-white">{c.unreadCount}</span>}
                    </span>
                  </span>
                </Link>
              </ShowThread>
            );
          })
        )}
        {contacts.length >= limit && (
          <Link href={href({ limit: String(limit + 40) })} scroll={false} className="block w-full border-t border-gray-100 py-3 text-center text-xs font-semibold text-primary-600 hover:bg-gray-50">
            Show more
          </Link>
        )}
      </div>
    </>
  );

  const thread = !selected ? (
    <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
      <div className="relative mb-5 h-20 w-28">
        <div className="absolute start-0 top-0 h-10 w-20 rounded-2xl rounded-bl-md bg-white shadow-sm ring-1 ring-gray-950/5" />
        <div className="absolute end-0 bottom-0 h-10 w-20 rounded-2xl rounded-br-md bg-primary-600/90 shadow-sm" />
      </div>
      {counts.all > 0 ? (
        <>
          <p className="text-sm font-semibold text-gray-950">Pick a conversation</p>
          <p className="mt-1 max-w-xs text-sm text-gray-500">Choose a chat on the left to read it and reply.</p>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-gray-950">Reply faster with automation</p>
          <p className="mt-1 max-w-xs text-sm text-gray-500">Set up an auto-reply so nobody waits while you&apos;re busy.</p>
          <Link href="/admin/instagram/dm-auto-reply" className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-950 shadow-sm ring-1 ring-gray-950/10 hover:bg-gray-50">
            <BoltIcon className="size-4 text-gray-400" /> Set up auto-replies
          </Link>
        </>
      )}
    </div>
  ) : (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <BackToList />
        <ContactAvatar contact={selected} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-950">{contactHandle(selected)}</p>
          <p className="flex min-w-0 items-center gap-1.5 truncate text-xs whitespace-nowrap text-gray-500">
            <SourceIcon source={selected.channel.source} />
            {sourceLabel(selected.channel.source)}
            {paused && (
              <>
                <span className="text-gray-300">·</span> <span className="text-blue-600">You&apos;re replying</span>
              </>
            )}
            {selected.optedOut && (
              <>
                <span className="text-gray-300">·</span> <span className="text-amber-600">Opted out of auto-replies</span>
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ActButton
            action={toggleDone.bind(null, selected.id)}
            className={cx(
              "hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition sm:inline-flex",
              selected.isDone ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "text-gray-700 ring-gray-200 hover:bg-gray-50",
            )}
          >
            {selected.isDone ? <ArrowUturnLeftIcon className="size-3.5" /> : <CheckIcon className="size-3.5" />}
            {selected.isDone ? "Reopen" : "Mark done"}
          </ActButton>
          <ActButton action={toggleStar.bind(null, selected.id)} title={selected.isStarred ? "Unstar" : "Star"} className={cx("rounded-lg p-2 transition hover:bg-gray-100", selected.isStarred ? "text-amber-400" : "text-gray-400 hover:text-amber-400")}>
            {selected.isStarred ? <StarSolid className="size-5" /> : <StarIcon className="size-5" />}
          </ActButton>
          <DetailsToggle />
        </div>
      </div>

      <ThreadScroll contactId={selected.id} count={messages.length}>
        {groups.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-gray-400">No messages in this conversation yet.</div>
        ) : (
          groups.map(([k, list]) => (
            <div key={k}>
              <div className="sticky top-0 z-10 flex justify-center py-3">
                <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-gray-500 shadow-sm ring-1 ring-gray-950/5 backdrop-blur">{dayLabel(k)}</span>
              </div>
              {list.map((m, i) => {
                const out = m.direction === "out";
                const lastInRun = list[i + 1]?.direction !== m.direction;
                const card = (m.payload as { card?: Card } | null)?.card;
                return (
                  <div key={m.id} className={cx("flex items-end gap-2", out ? "justify-end" : "justify-start", lastInRun ? "mb-3" : "mb-1")}>
                    {!out && <span className="w-7 shrink-0">{lastInRun && <ContactAvatar contact={selected!} size="sm" />}</span>}
                    {card ? (
                      <div className="w-60 overflow-hidden rounded-2xl border border-black/10 bg-white text-xs shadow-sm">
                        {card.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={card.imageUrl} alt="" className="h-28 w-full object-cover" />
                        )}
                        <div className="px-3 py-2">
                          <p className="font-semibold text-gray-900">{card.title}</p>
                          <p className="text-gray-500">{card.subtitle}</p>
                        </div>
                        {(card.buttons ?? []).map((b) => (
                          <a key={b.title} href={b.url ?? "#"} target="_blank" rel="noopener" className="block border-t border-black/6 py-1.5 text-center font-semibold text-primary-600">
                            {b.title}
                          </a>
                        ))}
                        <p className="px-3 pb-1.5 text-end text-[10px] text-gray-400">
                          {m.sentBy === "bot" ? "🤖 " : ""}
                          {time.format(m.createdAt)}
                        </p>
                      </div>
                    ) : (
                      <div
                        className={cx(
                          "max-w-[72%] px-3.5 py-2 text-sm shadow-sm",
                          out ? "rounded-2xl bg-primary-600 text-white" : "rounded-2xl bg-white text-gray-800 ring-1 ring-gray-950/5",
                          out && lastInRun && "rounded-br-md",
                          !out && lastInRun && "rounded-bl-md",
                          out && m.status === "failed" && "ring-2 ring-red-500",
                        )}
                      >
                        <p className="break-words whitespace-pre-line">{m.text}</p>
                        <p className={cx("mt-1 flex items-center justify-end gap-1 text-[10px]", out ? "text-white/70" : "text-gray-400")}>
                          {out && m.sentBy && <span>{m.sentBy === "bot" ? "🤖 Auto" : m.sentBy} ·</span>}
                          {time.format(m.createdAt)}
                          {out && m.status === "failed" ? (
                            <span className="font-semibold text-white" title={m.error ?? undefined}>
                              · Not sent
                            </span>
                          ) : (
                            out && <CheckIcon className="size-3" />
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </ThreadScroll>

      {canReply(selected) ? (
        <Composer key={selected.id} contactId={selected.id} products={products} paused={paused} />
      ) : (
        <div className="shrink-0 border-t border-gray-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          Instagram only allows replies within 24 hours of the customer&apos;s last message. You can reply again when they message you.
          {selected.phone && ` Or call / WhatsApp them on ${selected.phone}.`}
        </div>
      )}
    </>
  );

  const details = selected && (
    <div key={selected.id}>
      <div className="flex flex-col items-center px-5 pt-2 pb-5 text-center min-[1800px]:pt-6">
        <ContactAvatar contact={selected} size="lg" />
        <p className="mt-3 text-base font-semibold text-gray-950">{contactName(selected)}</p>
        {selected.username && (
          <a href={`https://instagram.com/${selected.username.replace(/^@/, "")}`} target="_blank" rel="noopener" className="text-sm text-gray-500 hover:text-primary-600">
            @{selected.username.replace(/^@/, "")}
          </a>
        )}
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
          <SourceIcon source={selected.channel.source} /> {sourceLabel(selected.channel.source)}
        </span>
      </div>

      <div className="space-y-2 border-t border-gray-200 p-5">
        <p className="text-xs font-semibold text-gray-950">Automation</p>
        <BotToggle contactId={selected.id} paused={paused} resumeIn={selected.botPausedUntil && paused ? until(selected.botPausedUntil) : null} hours={pauseHours} />
      </div>

      <div className="border-t border-gray-200 p-5">
        <p className="mb-2 text-xs font-semibold text-gray-950">Phone</p>
        <PhoneForm contactId={selected.id} phone={selected.phone ?? ""} />
        {selected.customer && (
          <p className="mt-2 text-xs text-emerald-600">
            Website customer:{" "}
            <Link href={`/admin/customers/${selected.customer.id}`} className="font-semibold hover:underline">
              {selected.customer.name}
            </Link>
          </p>
        )}
        {orders.map((o) => (
          <Link key={o.id} href={`/admin/orders/${o.id}`} className="mt-2 flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-xs hover:bg-gray-100">
            <span className="font-semibold text-gray-800">#{o.number}</span>
            <span className="text-gray-500">
              {formatInr(Number(o.total))} · {ORDER_STATUS[o.status].label}
            </span>
          </Link>
        ))}
      </div>

      <div className="border-t border-gray-200 p-5">
        <p className="mb-2 text-xs font-semibold text-gray-950">Tags</p>
        <TagEditor contactId={selected.id} tags={asList(selected.tags)} />
      </div>

      <div className="border-t border-gray-200 p-5">
        <NoteEditor contactId={selected.id} note={selected.notes ?? ""} />
      </div>

      <dl className="space-y-3 border-t border-gray-200 p-5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-gray-500">First seen</dt>
          <dd className="text-end text-gray-950">{date.format(selected.createdAt)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-gray-500">Last message</dt>
          <dd className="text-end text-gray-950">{selected.lastMessageAt ? dateTime.format(selected.lastMessageAt) : "—"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-gray-500">Comments</dt>
          <dd className="text-end text-gray-950">{commentCount}</dd>
        </div>
      </dl>
    </div>
  );

  return <InboxShell key={selected?.id ?? 0} selected={Boolean(selected)} list={list} thread={thread} details={details} />;
}
