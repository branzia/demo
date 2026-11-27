import type { Metadata } from "next";
import { SettingsPageView } from "../settings/settings-page";

export const metadata: Metadata = { title: "Home & pages" };

export default function WebsiteContentPage() {
  return <SettingsPageView id="website" breadcrumbs={[{ label: "Website" }]} />;
}
