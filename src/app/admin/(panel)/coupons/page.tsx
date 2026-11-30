import type { Metadata } from "next";
import Link from "next/link";
import { PauseIcon, PlayIcon, PlusIcon } from "@heroicons/react/20/solid";
import { PencilSquareIcon, TicketIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { formatInr } from "@/modules/catalog/pricing";
import { couponState, couponUses, describeCoupon, todayIn, type CouponState } from "@/modules/coupons/service";
import { toggleCoupon } from "@/modules/coupons/admin-actions";
import { ActionModal } from "@/components/admin/action-modal";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { ButtonLink, cx, PageHeader, Table } from "@/components/ui";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Coupons" };

const STATE_BADGE: Record<CouponState, string> = {
  Active: "bg-green-50 text-green-700 ring-green-600/20",
  Scheduled: "bg-sky-50 text-sky-700 ring-sky-600/20",
  Disabled: "bg-gray-50 text-gray-600 ring-gray-600/10",
  Expired: "bg-amber-50 text-amber-700 ring-amber-600/20",
  "Used up": "bg-red-50 text-red-700 ring-red-600/10",
};
const dmy = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

export default async function CouponsPage({ searchParams }: PageProps<"/admin/coupons">) {
  const admin = await requireAdmin("coupons.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.CouponWhereInput = q ? { OR: [{ code: like(q) }, { description: like(q) }] } : {};

  const [coupons, total, categories] = await Promise.all([
    db.coupon.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * perPage, take: perPage }),
    db.coupon.count({ where }),
    db.category.findMany({ select: { id: true, name: true } }),
  ]);
  const codes = coupons.map((c) => c.code);
  const [uses, given] = await Promise.all([
    couponUses(codes),
    codes.length ? db.order.groupBy({ by: ["couponCode"], where: { couponCode: { in: codes }, status: { not: "cancelled" } }, _sum: { discount: true } }) : [],
  ]);
  const givenBy = new Map(given.map((g) => [g.couponCode, Number(g._sum.discount ?? 0)]));
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const today = todayIn();
  const canEdit = can(admin, "coupons.edit");

  const link = (p: { page?: number; perPage?: number }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const str = params.toString();
    return `/admin/coupons${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Coupons", href: "/admin/coupons" }, { label: "List" }]}
        title="Coupons"
        actions={canEdit && <ButtonLink href="/admin/coupons/new" icon={PlusIcon}>New coupon</ButtonLink>}
      />
      <Table
        toolbar={<TableSearch q={q} />}
        head={["Code", "Discount", <span key="u" className="block text-center">Uses</span>, "Discount given", "Status", "Expires", ""]}
        empty={coupons.length ? undefined : "No coupons yet"}
        emptyText="Create a code like WELCOME10 to give customers a discount at checkout."
        emptyIcon={TicketIcon}
        footer={<TablePagination page={page} perPage={perPage} total={total} href={link} />}
      >
        {coupons.map((c) => {
          const used = uses.get(c.code) ?? 0;
          const state = couponState(c, used, today);
          const cats = (Array.isArray(c.categoryIds) ? (c.categoryIds as unknown[]).map(Number) : []).flatMap((id) => catName.get(id) ?? []);
          return (
            <tr key={c.id} className="transition hover:bg-gray-50">
              <td>
                {canEdit ? (
                  <Link href={`/admin/coupons/${c.id}`} className="font-mono font-semibold hover:text-primary-600">{c.code}</Link>
                ) : (
                  <span className="font-mono font-semibold">{c.code}</span>
                )}
                {c.description && <p className="text-gray-500">{c.description}</p>}
              </td>
              <td className="max-w-72 whitespace-normal">
                {describeCoupon(c, cats)}
                {c.firstOrderOnly && <p className="text-xs text-gray-500">First order only</p>}
              </td>
              <td className="text-center tabular-nums">
                {used}
                {c.usageLimit ? ` / ${c.usageLimit}` : ""}
              </td>
              <td className="tabular-nums">{formatInr(givenBy.get(c.code) ?? 0)}</td>
              <td>
                <span className={cx("inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset", STATE_BADGE[state])}>{state}</span>
                {!c.isPublic && <span className="ml-1.5 text-xs text-gray-500">Secret</span>}
              </td>
              <td className="text-gray-600">{c.expiresAt ? dmy.format(c.expiresAt) : "—"}</td>
              <td>
                {canEdit && (
                  <div className="flex items-center justify-end gap-1">
                    <ActionModal
                      label={c.isActive ? "Turn off" : "Turn on"}
                      iconOnly
                      icon={c.isActive ? <PauseIcon /> : <PlayIcon />}
                      title={`${c.isActive ? "Turn off" : "Turn on"} ${c.code}`}
                      description={c.isActive ? "Customers won’t be able to use this code until you turn it on again." : "Customers can use this code again (if it isn’t expired)."}
                      action={toggleCoupon.bind(null, c.id)}
                    />
                    <Link href={`/admin/coupons/${c.id}`} title="Edit" aria-label={`Edit ${c.code}`} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                      <PencilSquareIcon className="size-5" />
                    </Link>
                  </div>
                )}
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
