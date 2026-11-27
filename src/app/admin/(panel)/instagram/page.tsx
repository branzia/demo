import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Instagram & Facebook" };

export default async function InstagramPage() {
  await requireAdmin("instagram.view");
  return (
    <ComingSoon
      title="Instagram & Facebook"
      description="Comment and DM automations, inbox and contacts."
      phase="Phase 9"
      features={["Dashboard and Meta app setup", "Posts & Reels", "Comment automations with keyword rules", "DM auto reply, chat menu, ice breakers", "Comments with protection", "Inbox and contacts"]}
    />
  );
}
