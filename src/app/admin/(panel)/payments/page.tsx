import type { Metadata } from "next";
import { SettingsPageView } from "../settings/settings-page";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage() {
  return <SettingsPageView id="payments" breadcrumbs={[{ label: "Account" }]} />;
}
