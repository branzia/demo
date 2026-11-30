import { notFound } from "next/navigation";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { ClusterLayout } from "@/components/admin/cluster-nav";
import { WHATSAPP_NAV } from "@/components/admin/cluster-items";

/** WhatsApp broadcasts: one sidebar entry with its own sub-navigation, like the original panel. */
export default async function WhatsAppLayout({ children }: LayoutProps<"/admin/whatsapp">) {
  await requireAdmin("whatsapp.view");
  if (!(await getSettings()).feature_whatsapp) notFound();
  return (
    <>
      <p className="mb-2 text-sm font-medium text-gray-500">WhatsApp</p>
      <ClusterLayout items={WHATSAPP_NAV}>{children}</ClusterLayout>
    </>
  );
}
