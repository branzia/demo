import type { Metadata } from "next";
import { SettingsPageView } from "../settings/settings-page";

export const metadata: Metadata = { title: "Shipping" };

export default function ShippingPage() {
  return <SettingsPageView id="shipping" breadcrumbs={[{ label: "Account" }]} />;
}
