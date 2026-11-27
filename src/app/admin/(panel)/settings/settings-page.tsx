import { notFound } from "next/navigation";
import { can, requireAdmin } from "@/modules/team/access";
import { findSettingPage } from "@/modules/settings/fields";
import { getSettings } from "@/modules/settings/service";
import { themeColors } from "@/modules/settings/theme-colors";
import type { Crumb } from "@/components/ui";
import { Field, Input } from "@/components/ui";
import { PaperAirplaneIcon, TruckIcon } from "@heroicons/react/24/outline";
import { gateways, shippingEnabled, gateway } from "@/modules/shipping/service";
import { ActionModal } from "@/components/admin/action-modal";
import { sendTestEmailAction } from "@/modules/notifications/admin-actions";
import { shopAddresses } from "@/modules/notifications/emails";
import { SettingsForm } from "./settings-form";
import { SettingsClusterForm } from "./settings-cluster-form";

/** Renders one settings page. Pages inside the Settings cluster get its sub-navigation. */
export async function SettingsPageView({ id, breadcrumbs, inCluster }: { id: string; breadcrumbs: Crumb[]; inCluster?: boolean }) {
  const admin = await requireAdmin("settings.view");
  const page = findSettingPage(id);
  if (!page) notFound();
  const theme = themeColors();
  // the colour pickers show the theme colour while a colour setting is blank
  const settings = { ...(await getSettings()), "theme:brand_color": theme.primary, "theme:accent_color": theme.accent, "theme:secondary_color": theme.secondary };
  const readOnly = !can(admin, "settings.edit");
  const headerActions =
    id === "emails" ? (
      <ActionModal
        label="Send test email"
        icon={<PaperAirplaneIcon />}
        title="Send a test email"
        description="Check that emails from your website arrive."
        submitLabel="Send"
        action={sendTestEmailAction}
      >
        <Field label="Send to" htmlFor="test-address">
          <Input id="test-address" name="address" type="email" required defaultValue={shopAddresses(settings)[0] ?? admin.email} />
        </Field>
      </ActionModal>
    ) : undefined;
  const slots = id === "shipping" ? shippingSlots() : undefined;

  return inCluster ? (
    <SettingsClusterForm page={page} values={settings} readOnly={readOnly} breadcrumbs={breadcrumbs} headerActions={headerActions} slots={slots} />
  ) : (
    <SettingsForm page={page} values={settings} readOnly={readOnly} breadcrumbs={breadcrumbs} headerActions={headerActions} slots={slots} />
  );
}

/** Admin → Shipping: the courier gateways and whether one is connected (like the original panel). */
function shippingSlots() {
  const connected = shippingEnabled();
  return {
    gateways: (
      <ul className="divide-y divide-gray-950/5">
        {gateways().map((g) => (
          <li key={g.key} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600">
              <TruckIcon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-gray-900">{g.name}</span>
                {g.status === "connected" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <span className="size-1.5 rounded-full bg-emerald-500" /> Connected
                  </span>
                ) : g.status === "not_connected" ? (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Not connected</span>
                ) : (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-500">Available</span>
                )}
              </span>
              <span className="mt-0.5 block text-xs text-gray-500">{g.description}</span>
            </span>
          </li>
        ))}
      </ul>
    ),
    courier: (
      <p className="text-sm text-gray-500">
        {connected ? `Connected to ${gateway()!.name}. Book couriers from each order.` : "Not connected. Courier orders use the courier charge and are sent by hand."}
      </p>
    ),
  };
}
