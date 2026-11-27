import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { ComingSoon } from "@/components/admin/coming-soon";
import { SETTINGS_NAV } from "@/components/admin/cluster-nav";

export const metadata: Metadata = { title: "AI assistant" };

export default async function AiAssistantPage() {
  await requireAdmin("settings.view");
  return (
    <ComingSoon
      title="AI assistant"
      description="Ask Claude or ChatGPT about orders, quotes, stock and broadcasts."
      breadcrumbs={[{ label: "Settings", href: "/admin/settings/general" }]}
      cluster={SETTINGS_NAV}
      phase="Phase 11"
      features={["Connect link for Claude or ChatGPT", "Read-only access", "Only roles with “AI assistant”", "See and remove connections"]}
    />
  );
}
