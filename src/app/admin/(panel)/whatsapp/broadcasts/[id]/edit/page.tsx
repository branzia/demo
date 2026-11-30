import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { isEditable } from "@/modules/whatsapp/labels";
import { PageHeader } from "@/components/ui";
import { CampaignForm } from "../../campaign-form";
import { campaignFormData } from "../../form-data";

export const metadata: Metadata = { title: "Edit broadcast" };

export default async function EditBroadcastPage({ params }: PageProps<"/admin/whatsapp/broadcasts/[id]/edit">) {
  await requireAdmin("whatsapp.edit");
  const c = await db.whatsAppCampaign.findUnique({ where: { id: Number((await params).id) || 0 } });
  if (!c) notFound();
  // the message and audience can change until sending starts
  if (c.startedAt || !isEditable(c.status)) redirect(`/admin/whatsapp/broadcasts/${c.id}`);
  const data = await campaignFormData(c);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Broadcasts", href: "/admin/whatsapp/broadcasts" }, { label: c.name, href: `/admin/whatsapp/broadcasts/${c.id}` }, { label: "Edit" }]} title={`Edit ${c.name}`} />
      <CampaignForm {...data} />
    </>
  );
}
