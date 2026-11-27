import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { deleteCoupon } from "@/modules/coupons/admin-actions";
import { Card, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { CouponForm } from "../coupon-form";

export const metadata: Metadata = { title: "Edit coupon" };

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const num = (v: unknown) => (v == null ? null : Number(v));

export default async function EditCouponPage({ params }: PageProps<"/admin/coupons/[id]">) {
  const admin = await requireAdmin("coupons.edit");
  const id = Number((await params).id);
  const [coupon, categories] = await Promise.all([
    Number.isInteger(id) ? db.coupon.findUnique({ where: { id } }) : null,
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);
  if (!coupon) notFound();

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Coupons", href: "/admin/coupons" }, { label: coupon.code }, { label: "Edit" }]} title={`Edit ${coupon.code}`} />
      <CouponForm
        categories={categories}
        coupon={{
          id: coupon.id,
          code: coupon.code,
          description: coupon.description,
          type: coupon.type,
          value: Number(coupon.value),
          maxDiscount: num(coupon.maxDiscount),
          minOrder: num(coupon.minOrder),
          categoryIds: Array.isArray(coupon.categoryIds) ? (coupon.categoryIds as unknown[]).map(Number) : [],
          firstOrderOnly: coupon.firstOrderOnly,
          perCustomer: coupon.perCustomer,
          usageLimit: coupon.usageLimit,
          startsAt: ymd(coupon.startsAt),
          expiresAt: ymd(coupon.expiresAt),
          isActive: coupon.isActive,
          isPublic: coupon.isPublic,
        }}
      />
      {can(admin, "coupons.delete") && (
        <Card title="Delete coupon" description="Past orders keep their discount; the code stops working." className="mt-8">
          <DeleteButton action={deleteCoupon.bind(null, coupon.id)} confirmText={`Delete coupon ${coupon.code}?`} label="Delete coupon" />
        </Card>
      )}
    </>
  );
}
