import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { PageHeader } from "@/components/ui";
import { CampaignForm } from "../campaign-form";
import { campaignFormData } from "../form-data";

export const metadata: Metadata = { title: "New broadcast" };

export default async function NewBroadcastPage() {
  await requireAdmin("whatsapp.edit");
  const data = await campaignFormData(null);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Broadcasts", href: "/admin/whatsapp/broadcasts" }, { label: "Create" }]} title="Create broadcast" />
      <CampaignForm {...data} />
    </>
  );
}
