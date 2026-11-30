import type { Metadata } from "next";
import Link from "next/link";
import { StarIcon } from "@heroicons/react/20/solid";
import { PhoneIcon, ShoppingBagIcon, UserPlusIcon, UsersIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/modules/team/access";
import { asList } from "@/modules/social/admin";
import { cx, PageHeader } from "@/components/ui";
import { StatTile } from "@/components/admin/stat-tile";
import { AvatarWithSource, contactHandle, Pager } from "@/components/admin/social";
import { NavSelect, SearchBox } from "@/components/admin/social-client";
import { ago, daysAgo } from "@/components/admin/time";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Contacts" };

const FILTERS = { all: "All", with_phone: "With phone", customers: "Website customers", starred: "Starred", opted_out: "Opted out" } as const;
type Filter = keyof typeof FILTERS;
const PER_PAGE = 25;

export default async function ContactsPage({ searchParams }: PageProps<"/admin/instagram/contacts">) {
  await requireAdmin("instagram.view");
  const sp = await searchParams;
  const filter: Filter = String(sp.filter ?? "") in FILTERS ? (String(sp.filter) as Filter) : "all";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const tag = typeof sp.tag === "string" ? sp.tag : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const byFilter: Record<Filter, Prisma.SocialContactWhereInput> = {
    all: {},
    with_phone: { phone: { not: null } },
    customers: { customerId: { not: null } },
    starred: { isStarred: true },
    opted_out: { optedOut: true },
  };
  const tagged = tag ? (await db.socialContact.findMany({ select: { id: true, tags: true } })).filter((c) => asList(c.tags).includes(tag)).map((c) => c.id) : null;
  const where: Prisma.SocialContactWhereInput = {
    ...byFilter[filter],
    ...(tagged && { id: { in: tagged } }),
    ...(q && { OR: [{ name: like(q) }, { username: like(q) }, { phone: like(q) }] }),
  };

  const [contacts, total, stats, allTags] = await Promise.all([
    db.socialContact.findMany({
      where,
      include: { channel: { select: { source: true } }, customer: { select: { id: true } }, _count: { select: { comments: true, messages: true } } },
      orderBy: [{ lastMessageAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    db.socialContact.count({ where }),
    Promise.all([
      db.socialContact.count(),
      db.socialContact.count({ where: { createdAt: { gte: daysAgo(7) } } }),
      db.socialContact.count({ where: byFilter.with_phone }),
      db.socialContact.count({ where: byFilter.customers }),
      db.socialContact.count({ where: byFilter.starred }),
      db.socialContact.count({ where: byFilter.opted_out }),
    ]),
    db.socialContact.findMany({ select: { tags: true } }).then((rows) => [...new Set(rows.flatMap((r) => asList(r.tags)))].sort()),
  ]);
  const [all, newWeek, withPhone, customers, starred, optedOut] = stats;
  const counts: Record<Filter, number> = { all, with_phone: withPhone, customers, starred, opted_out: optedOut };
  const keep = { filter: filter === "all" ? undefined : filter, q: q || undefined, tag: tag || undefined };
  const href = (p: Record<string, string | undefined>) => `?${new URLSearchParams(Object.entries({ ...keep, ...p }).filter(([, v]) => v) as [string, string][]).toString()}`;

  return (
    <div className="w-full space-y-6 pb-24">
      <PageHeader title="Contacts" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatTile label="Contacts" icon={UsersIcon} color="teal" value={all.toLocaleString("en-IN")} sub="Everyone who messaged or commented" />
        <StatTile label="New this week" icon={UserPlusIcon} color="sky" value={newWeek.toLocaleString("en-IN")} sub="Last 7 days" />
        <StatTile label="With phone" icon={PhoneIcon} color="amber" value={withPhone.toLocaleString("en-IN")} progress={all ? (withPhone / all) * 100 : 0} sub="Ready for a call or WhatsApp" />
        <StatTile label="Website customers" icon={ShoppingBagIcon} color="emerald" value={customers.toLocaleString("en-IN")} sub="Linked by phone number" />
      </div>

      <section className="overflow-hidden rounded-2xl border border-black/6 bg-white/80 shadow-[0_1px_2px_rgba(23,33,31,0.05)] backdrop-blur-xl">
        <div className="flex flex-col gap-3 border-b border-black/6 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(Object.entries(FILTERS) as [Filter, string][]).map(([key, label]) => (
              <Link
                key={key}
                href={href({ filter: key === "all" ? undefined : key, page: undefined })}
                className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors", filter === key ? "bg-primary-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200")}
              >
                {label} <span className={filter === key ? "text-white/70" : "text-gray-400"}>{counts[key]}</span>
              </Link>
            ))}
          </div>
          <div className="flex gap-2">
            {allTags.length > 0 && <NavSelect name="tag" value={tag} base={{ ...keep, page: undefined }} options={[{ value: "", label: "All tags" }, ...allTags.map((t) => ({ value: t, label: t }))]} />}
            <SearchBox value={q} base={keep} placeholder="Search name, username, phone" className="min-w-56" />
          </div>
        </div>

        {contacts.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <UsersIcon className="mx-auto size-7 text-gray-300" />
            <p className="mt-2 text-sm font-medium text-gray-700">No contacts {filter !== "all" || q || tag ? "match" : "yet"}</p>
            <p className="text-xs text-gray-400">People appear here after they DM you or comment on a post.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-black/6 text-[11px] font-bold tracking-wide text-gray-400 uppercase">
                    {["Contact", "Phone", "Tags", "Messages", "Comments", "Last active", ""].map((h, i) => (
                      <th key={i} className={cx("px-5 py-3", h === "Messages" || h === "Comments" ? "text-center" : "text-start")}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {contacts.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50/60">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <AvatarWithSource contact={c} source={c.channel.source} />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 truncate font-semibold text-gray-900">
                              {contactHandle(c)}
                              {c.isStarred && <StarIcon className="size-3.5 text-amber-400" />}
                            </p>
                            <p className="truncate text-xs text-gray-400">
                              {c.name && c.username ? c.name : ""}
                              {c.customer && <span className="text-emerald-600"> · customer</span>}
                              {c.optedOut && <span className="text-amber-600"> · opted out</span>}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-xs whitespace-nowrap">
                        {c.phone ? (
                          <a href={`tel:+91${c.phone}`} className="font-medium text-gray-700 hover:text-primary-600">
                            {c.phone}
                          </a>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex max-w-52 flex-wrap gap-1">
                          {asList(c.tags)
                            .slice(0, 3)
                            .map((t) => (
                              <span key={t} className="rounded-md bg-primary-50 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-primary-700">
                                {t}
                              </span>
                            ))}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-center font-semibold text-gray-600">{c._count.messages}</td>
                      <td className="px-5 py-3 text-center font-semibold text-gray-600">{c._count.comments}</td>
                      <td className="px-5 py-3 text-xs whitespace-nowrap text-gray-400">{ago(c.lastMessageAt ?? c.createdAt)}</td>
                      <td className="px-5 py-3 text-end">
                        <Link href={`/admin/instagram/inbox?contact=${c.id}`} className="text-xs font-semibold text-primary-600 hover:text-primary-800">
                          Open chat →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {total > PER_PAGE && (
              <div className="border-t border-black/6 px-4 py-3 sm:px-5">
                <Pager page={page} perPage={PER_PAGE} total={total} href={(p) => href({ page: String(p) })} />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
