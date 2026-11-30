import type { Metadata } from "next";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { adminLogout } from "@/modules/team/auth-actions";
import { getSettings } from "@/modules/settings/service";
import { BrandStyle } from "@/components/brand-style";
import { Wordmark } from "@/components/wordmark";
import { ADMIN_NAV } from "./nav";
import { AdminShell } from "./admin-shell";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

export default async function AdminPanelLayout({ children }: LayoutProps<"/admin">) {
  const [admin, settings] = await Promise.all([requireAdmin(), getSettings()]);

  const visible = ADMIN_NAV.flatMap((g) => g.items)
    .filter((i) => (!i.permission || can(admin, i.permission)) && (!i.feature || Boolean(settings[i.feature])))
    .map((i) => i.key);

  // Red counters next to Orders and Quote Requests, as in the original panel.
  const [needsAction, newQuotes, unreadNotifications, waPaused] = await Promise.all([
    visible.includes("orders") ? db.order.count({ where: { status: { in: ["placed", "proof_approved", "confirmed"] } } }) : 0,
    visible.includes("quotes") ? db.quoteRequest.count({ where: { status: "new" } }) : 0,
    db.adminNotification.count({ where: { adminId: admin.id, readAt: null } }),
    // broadcasts WhatsApp stopped (template rejected, account problem…)
    visible.includes("whatsapp") ? db.whatsAppCampaign.count({ where: { status: "paused", pausedReason: { not: null } } }) : 0,
  ]);

  return (
    <>
      <BrandStyle settings={settings} />
      <AdminShell
        initialCollapsed={(await cookies()).get("admin_sidebar")?.value === "collapsed"}
        visible={visible}
        badges={{ orders: needsAction, quotes: newQuotes, whatsapp: waPaused }}
        unreadNotifications={unreadNotifications}
        admin={{ name: admin.name, email: admin.email, role: admin.role.name }}
        wordmark={<Wordmark name={settings.store_name} logo={settings.logo} />}
        logout={adminLogout}
      >
        {children}
      </AdminShell>
    </>
  );
}
