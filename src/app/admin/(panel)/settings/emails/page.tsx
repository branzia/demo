import type { Metadata } from "next";
import { SettingsPageView } from "../settings-page";

export const metadata: Metadata = { title: "Email settings" };

export default function EmailSettingsPage() {
  return <SettingsPageView id="emails" inCluster breadcrumbs={[{ label: "Settings", href: "/admin/settings/general" }]} />;
}
