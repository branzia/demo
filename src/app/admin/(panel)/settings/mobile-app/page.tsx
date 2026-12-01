import type { Metadata } from "next";
import { ClockIcon, DevicePhoneMobileIcon, QrCodeIcon } from "@heroicons/react/24/outline";
import { DevicePhoneMobileIcon as PhoneSolid } from "@heroicons/react/20/solid";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { deviceName, PAIRING_SECONDS } from "@/modules/mobile/pairing";
import { signOutAllPhones, signOutPhone } from "@/modules/mobile/admin-actions";
import { PageHeader } from "@/components/ui";
import { ClusterLayout, SETTINGS_NAV } from "@/components/admin/cluster-nav";
import { ActionModal } from "@/components/admin/action-modal";
import { ago } from "@/components/admin/time";
import { AlertsForm, PairingPanel } from "./mobile-client";

export const metadata: Metadata = { title: "Mobile app" };

const card = "overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-950/5";
const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });

/** Sign the shop app in by scanning a short-lived QR code; see and sign out phones; choose push alerts. */
export default async function MobileAppPage() {
  const admin = await requireAdmin();
  const [settings, phones] = await Promise.all([
    getSettings(),
    db.apiToken.findMany({ where: { adminId: admin.id }, orderBy: [{ lastUsedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }] }),
  ]);

  const steps: [string, typeof DevicePhoneMobileIcon][] = [
    [`Open the ${settings.store_name} app on your phone.`, DevicePhoneMobileIcon],
    ["Tap “Scan QR to sign in” and point the camera at the code.", QrCodeIcon],
    [`Each code works once and expires after ${PAIRING_SECONDS / 60} minutes.`, ClockIcon],
  ];

  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Settings", href: "/admin/settings/general" }, { label: "Mobile app" }]} title="Mobile app" />
      <ClusterLayout items={SETTINGS_NAV}>
        <div className="@container">
          <div className="grid grid-cols-1 gap-6 @5xl:grid-cols-[minmax(0,1fr)_320px] @5xl:items-start">
            <section className={card}>
              <div className="flex items-start gap-3 p-5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white">
                  <DevicePhoneMobileIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-gray-950">{settings.store_name} app</h3>
                  <p className="mt-0.5 text-xs text-gray-500">Get order alerts and update orders from your phone. Scan a QR code to sign in, no password needed.</p>
                </div>
              </div>
              <ul className="mx-5 divide-y divide-gray-950/5 rounded-xl ring-1 ring-gray-950/5">
                {steps.map(([text, IconCmp], i) => (
                  <li key={text} className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-[11px] font-semibold text-primary-700">{i + 1}</span>
                    <span className="min-w-0 flex-1">{text}</span>
                    <IconCmp className="size-4 shrink-0 text-gray-400" />
                  </li>
                ))}
              </ul>
              <PairingPanel />
            </section>

            <aside className="space-y-6">
              <section className={card}>
                <div className="flex items-center justify-between border-b border-gray-950/5 px-5 py-4">
                  <h3 className="text-sm font-semibold text-gray-950">Phones signed in</h3>
                  {phones.length > 0 ? (
                    <ActionModal
                      label="Sign out all"
                      variant="link"
                      title="Sign out of the app on every phone?"
                      description="Each phone will need a new QR code to sign in again."
                      submitLabel="Sign out all"
                      submitVariant="danger"
                      action={signOutAllPhones}
                      triggerClassName="text-xs font-semibold text-red-600 hover:text-red-700"
                    />
                  ) : (
                    <span className="text-xs text-gray-400">0 phones</span>
                  )}
                </div>
                {phones.length === 0 ? (
                  <div className="flex flex-col items-center px-5 py-10 text-center">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                      <DevicePhoneMobileIcon className="size-5" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-gray-700">No phones yet</p>
                    <p className="mt-0.5 text-xs text-gray-500">Phones you sign in with the QR code show up here.</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-950/5">
                    {phones.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
                          <PhoneSolid className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-950">{deviceName(p.name)}</p>
                          <p className="truncate text-xs text-gray-500">
                            Since {shortDate(p.createdAt)} · used {p.lastUsedAt ? ago(p.lastUsedAt) : "never"}
                          </p>
                        </div>
                        <ActionModal
                          label="Sign out"
                          title={`Sign ${deviceName(p.name)} out?`}
                          description="It will need a new QR code to sign in again."
                          submitLabel="Sign out"
                          submitVariant="danger"
                          action={signOutPhone.bind(null, p.id)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className={card}>
                <div className="border-b border-gray-950/5 px-5 py-4">
                  <h3 className="text-sm font-semibold text-gray-950">Phone alerts</h3>
                  <p className="text-xs text-gray-500">Push notifications the app sends you</p>
                </div>
                <AlertsForm
                  values={{ notify_new_order: settings.notify_new_order, notify_new_quote: settings.notify_new_quote, notify_new_message: settings.notify_new_message }}
                  canEdit={can(admin, "settings.edit")}
                />
              </section>
            </aside>
          </div>
        </div>
      </ClusterLayout>
    </>
  );
}
