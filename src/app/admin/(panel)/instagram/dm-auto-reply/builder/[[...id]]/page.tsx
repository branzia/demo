import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { formatInr } from "@/modules/catalog/pricing";
import { appUrl } from "@/modules/notifications/mail-layout";
import { asList } from "@/modules/social/admin";
import { DmBuilder } from "./dm-builder";

export const metadata: Metadata = { title: "DM auto reply" };

export default async function DmBuilderPage({ params }: PageProps<"/admin/instagram/dm-auto-reply/builder/[[...id]]">) {
  await requireAdmin("instagram.edit");
  const { id } = await params;
  const a = id?.[0] ? await db.automation.findFirst({ where: { id: Number(id[0]) || 0, trigger: "dm" } }) : null;
  if (id?.[0] && !a) notFound();

  const [products, settings, otherAny] = await Promise.all([
    db.product.findMany({ where: { isAvailable: true }, select: { id: true, name: true, image: true, minPrice: true, isQuote: true }, orderBy: { name: "asc" } }),
    getSettings(),
    db.automation.count({ where: { trigger: "dm", matchAny: true, id: { not: a?.id ?? 0 } } }),
  ]);

  return (
    <DmBuilder
      initial={{
        automationId: a?.id ?? null,
        name: a?.name ?? "",
        triggerMode: a?.matchAny ? "any" : "keywords",
        keywords: asList(a?.keywords),
        message: a?.dmMessage ?? "",
        productId: a?.productId ?? null,
        createQuote: a?.createQuote ?? false,
        oncePerUser: a?.oncePerUser ?? false,
        channel: a?.channel === "instagram" || a?.channel === "facebook" ? a.channel : "both",
      }}
      status={a?.status ?? null}
      otherAnyExists={otherAny > 0}
      products={products.map((p) => ({ id: p.id, name: p.name, image: p.image ? (p.image.startsWith("/") || /^https?:/.test(p.image) ? p.image : `/${p.image}`) : null, price: p.isQuote || p.minPrice === null ? null : `From ${formatInr(Number(p.minPrice))}` }))}
      vars={{ shop: settings.store_name, phone: settings.mobile, website: appUrl() }}
    />
  );
}
