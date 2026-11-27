import type { Metadata } from "next";
import { requireAdmin } from "@/modules/team/access";
import { ComingSoon } from "@/components/admin/coming-soon";
import { SETTINGS_NAV } from "@/components/admin/cluster-nav";

export const metadata: Metadata = { title: "Mobile app" };

export default async function MobileAppPage() {
  await requireAdmin("settings.view");
  return (
    <ComingSoon
      title="Mobile app"
      description="Sign in to the shop's mobile app by scanning a QR code."
      breadcrumbs={[{ label: "Settings", href: "/admin/settings/general" }]}
      cluster={SETTINGS_NAV}
      phase="Phase 11"
      features={["QR code sign-in, no password", "Phones signed in", "Order alerts on the phone", "Sign a phone out"]}
    />
  );
}
