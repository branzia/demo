import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { ClusterLayout } from "@/components/admin/cluster-nav";
import { INSTAGRAM_NAV } from "@/components/admin/cluster-items";

/** Instagram & Facebook: one sidebar entry with its own sub-navigation, like the original panel. */
export default async function InstagramLayout({ children }: LayoutProps<"/admin/instagram">) {
  await requireAdmin("instagram.view");
  if (!(await getSettings()).feature_instagram) notFound();
  const unread = await db.socialContact.aggregate({ _sum: { unreadCount: true } });
  const items = INSTAGRAM_NAV.map((i) => (i.href.endsWith("/inbox") ? { ...i, badge: unread._sum.unreadCount ?? 0 } : i));
  return (
    <>
      <p className="mb-2 text-sm font-medium text-gray-500">Instagram &amp; Facebook</p>
      <ClusterLayout items={items}>{children}</ClusterLayout>
    </>
  );
}
