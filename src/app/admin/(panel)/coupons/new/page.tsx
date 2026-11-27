import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { PageHeader } from "@/components/ui";
import { CouponForm } from "../coupon-form";

export const metadata: Metadata = { title: "Create coupon" };

export default async function NewCouponPage() {
  await requireAdmin("coupons.edit");
  const categories = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Coupons", href: "/admin/coupons" }, { label: "Create" }]} title="Create Coupon" />
      <CouponForm categories={categories} />
    </>
  );
}
