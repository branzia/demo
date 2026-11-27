import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "WhatsApp" };

export default async function WhatsAppPage() {
  await requireAdmin("whatsapp.view");
  return (
    <ComingSoon
      title="WhatsApp"
      description="Broadcast campaigns to customers who opted in."
      phase="Phase 10"
      features={["Dashboard and number quality", "Broadcasts with scheduling", "Contacts with consent and CSV import", "Groups", "Templates synced from Meta", "Cost estimate and activity log"]}
    />
  );
}
