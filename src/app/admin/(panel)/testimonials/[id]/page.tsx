import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { todayIn } from "@/modules/coupons/service";
import { deleteTestimonial } from "@/modules/website/testimonial-actions";
import { Card, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/delete-button";
import { TestimonialForm } from "../testimonial-form";

export const metadata: Metadata = { title: "Edit testimonial" };

export default async function EditTestimonialPage({ params }: PageProps<"/admin/testimonials/[id]">) {
  const admin = await requireAdmin("website.edit");
  const id = Number((await params).id);
  const t = Number.isInteger(id) ? await db.testimonial.findUnique({ where: { id } }) : null;
  if (!t) notFound();
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Testimonials", href: "/admin/testimonials" }, { label: t.name }, { label: "Edit" }]} title={`Edit ${t.name}`} />
      <TestimonialForm today={todayIn()} testimonial={{ ...t, givenOn: t.givenOn ? t.givenOn.toISOString().slice(0, 10) : "" }} />
      {can(admin, "website.delete") && (
        <Card title="Delete testimonial" description="To keep it but stop showing it, untick “Show on website” instead." className="mt-8">
          <DeleteButton action={deleteTestimonial.bind(null, t.id)} confirmText={`Delete ${t.name}’s testimonial?`} label="Delete testimonial" />
        </Card>
      )}
    </>
  );
}
