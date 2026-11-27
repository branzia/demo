import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { todayIn } from "@/modules/coupons/service";
import { PageHeader } from "@/components/ui";
import { TestimonialForm } from "../testimonial-form";

export const metadata: Metadata = { title: "Add testimonial" };

export default async function NewTestimonialPage() {
  await requireAdmin("website.edit");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Testimonials", href: "/admin/testimonials" }, { label: "Create" }]} title="Add testimonial" />
      <TestimonialForm today={todayIn()} />
    </>
  );
}
