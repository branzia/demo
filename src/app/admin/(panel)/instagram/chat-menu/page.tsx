import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { ChatMenuForm } from "./chat-menu-form";

export const metadata: Metadata = { title: "Chat Menu" };

export default async function ChatMenuPage() {
  await requireAdmin("instagram.edit");
  const [s, products] = await Promise.all([getSettings(), db.product.findMany({ where: { isAvailable: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })]);
  const items = (Array.isArray(s.chat_menu) ? s.chat_menu : []).map((i) => ({
    title: String(i?.title ?? ""),
    reply: String(i?.reply ?? ""),
    productId: i?.productId ? Number(i.productId) : null,
    handover: Boolean(i?.handover),
  }));
  return (
    <ChatMenuForm
      initial={{ welcomeEnabled: s.welcome_enabled, welcomeMessage: s.welcome_message, pauseHours: Number(s.bot_pause_hours) || 0, items }}
      products={products}
      shop={s.store_name}
    />
  );
}
