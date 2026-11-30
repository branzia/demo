import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeSlashIcon, PlusIcon } from "@heroicons/react/20/solid";
import { ChatBubbleBottomCenterTextIcon, PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { deleteTestimonialRow, moveTestimonial } from "@/modules/website/testimonial-actions";
import { ActionModal } from "@/components/admin/action-modal";
import { TableSearch } from "@/components/admin/list-toolbar";
import { Badge, ButtonLink, PageHeader, Table } from "@/components/ui";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Testimonials" };

const monthYear = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

export default async function TestimonialsPage({ searchParams }: PageProps<"/admin/testimonials">) {
  const admin = await requireAdmin("website.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const testimonials = await db.testimonial.findMany({
    where: q ? { OR: [{ name: like(q) }, { message: like(q) }] } : {},
    orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
  });
  const canEdit = can(admin, "website.edit");
  const canDelete = can(admin, "website.delete");
  const reorder = canEdit && !q && testimonials.length > 1;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Testimonials", href: "/admin/testimonials" }, { label: "List" }]}
        title="Testimonials"
        description="What happy customers say — the first six visible ones show on the home page."
        actions={canEdit && <ButtonLink href="/admin/testimonials/new" icon={PlusIcon}>Add testimonial</ButtonLink>}
      />
      <Table
        toolbar={<TableSearch q={q} />}
        head={[...(reorder ? [""] : []), "", "Name", "Message", "Rating", "Date", "Status", ""]}
        empty={testimonials.length ? undefined : "No testimonials yet"}
        emptyText="Add what happy customers say — they show on the home page."
        emptyIcon={ChatBubbleBottomCenterTextIcon}
      >
        {testimonials.map((t, i) => (
          <tr key={t.id} className="transition hover:bg-gray-50">
            {reorder && (
              <td className="w-14">
                <div className="flex flex-col">
                  <form action={moveTestimonial.bind(null, t.id, "up")}>
                    <button disabled={i === 0} className="rounded p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-30" aria-label="Move up" title="Move up">
                      <ArrowUpIcon className="size-4" />
                    </button>
                  </form>
                  <form action={moveTestimonial.bind(null, t.id, "down")}>
                    <button disabled={i === testimonials.length - 1} className="rounded p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-30" aria-label="Move down" title="Move down">
                      <ArrowDownIcon className="size-4" />
                    </button>
                  </form>
                </div>
              </td>
            )}
            <td className="w-14">
              {t.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.photo} alt="" className="size-10 rounded-full object-cover ring-1 ring-gray-950/5" loading="lazy" />
              ) : (
                <div className="grid size-10 place-items-center rounded-full bg-gray-100 text-xs font-semibold text-gray-500">{t.name.slice(0, 1).toUpperCase()}</div>
              )}
            </td>
            <td>
              {canEdit ? (
                <Link href={`/admin/testimonials/${t.id}`} className="font-semibold hover:text-primary-600">{t.name}</Link>
              ) : (
                <span className="font-semibold">{t.name}</span>
              )}
              {t.location && <p className="text-gray-500">{t.location}</p>}
            </td>
            <td className="max-w-md whitespace-normal text-gray-600">{t.message.length > 80 ? `${t.message.slice(0, 80)}…` : t.message}</td>
            <td className="text-amber-500" aria-label={`${t.rating} out of 5`}>
              {"★".repeat(t.rating)}
              <span className="text-gray-300">{"★".repeat(5 - t.rating)}</span>
            </td>
            <td className="text-gray-600">{t.givenOn ? monthYear.format(t.givenOn) : "—"}</td>
            <td>{t.isActive ? <Badge tone="green" icon={EyeIcon}>Visible</Badge> : <Badge tone="gray" icon={EyeSlashIcon}>Hidden</Badge>}</td>
            <td>
              <div className="flex items-center justify-end gap-1">
                {canEdit && (
                  <Link href={`/admin/testimonials/${t.id}`} title="Edit" aria-label={`Edit ${t.name}`} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                    <PencilSquareIcon className="size-5" />
                  </Link>
                )}
                {canDelete && (
                  <ActionModal
                    label="Delete"
                    iconOnly
                    icon={<TrashIcon />}
                    triggerClassName="hover:text-red-600!"
                    title={`Delete ${t.name}’s testimonial`}
                    description="Are you sure you would like to do this?"
                    submitLabel="Delete"
                    submitVariant="danger"
                    action={deleteTestimonialRow.bind(null, t.id)}
                  />
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
