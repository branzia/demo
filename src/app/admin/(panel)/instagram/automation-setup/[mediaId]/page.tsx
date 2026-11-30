import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import type { Automation, AutomationRule } from "@/generated/prisma/client";
import { requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { formatInr } from "@/modules/catalog/pricing";
import { absUrl, appUrl } from "@/modules/notifications/mail-layout";
import { allMediaAutomation, asList, channelPicture, connectedChannels } from "@/modules/social/admin";
import type { RuleInput } from "@/modules/social/automation-input";
import { mediaPreview } from "@/components/admin/social";
import { CommentBuilder, type ScopeState } from "./comment-builder";

export const metadata: Metadata = { title: "Comment automation" };

const toRule = (r: AutomationRule): RuleInput => ({
  id: r.id,
  name: r.name ?? "",
  keywords: asList(r.keywords),
  publicReplyEnabled: r.publicReplyEnabled,
  publicReplies: asList(r.publicReplies).length ? asList(r.publicReplies) : [""],
  dmEnabled: r.dmEnabled,
  dmMessage: r.dmMessage ?? "",
  productId: r.productId,
  createQuote: r.createQuote,
  enabled: r.enabled,
});

function toScope(a: (Automation & { rules: AutomationRule[] }) | null): ScopeState | null {
  if (!a) return null;
  const rules = [...a.rules].sort((x, y) => x.position - y.position || x.id - y.id);
  return {
    automationId: a.id,
    status: a.status,
    oncePerUser: a.oncePerUser,
    rules: rules.filter((r) => !r.matchAny).map(toRule),
    fallback: rules.find((r) => r.matchAny) ? toRule(rules.find((r) => r.matchAny)!) : null,
  };
}

export default async function AutomationSetup({ params, searchParams }: PageProps<"/admin/instagram/automation-setup/[mediaId]">) {
  await requireAdmin("instagram.edit");
  const { mediaId } = await params;
  const from = String((await searchParams).from ?? "");
  const returnUrl = from.startsWith("/") && !from.startsWith("//") ? from : "/admin/instagram/comment-automations";

  const media = mediaId === "all" ? null : await db.socialMedia.findUnique({ where: { id: Number(mediaId) || 0 } });
  if (mediaId !== "all" && !media) notFound();

  const [own, all, products, settings, connected] = await Promise.all([
    media ? db.automation.findFirst({ where: { trigger: "comment", mediaId: media.id }, include: { rules: true } }) : null,
    allMediaAutomation(),
    db.product.findMany({ where: { isAvailable: true }, select: { id: true, name: true, slug: true, minPrice: true, isQuote: true }, orderBy: { name: "asc" } }),
    getSettings(),
    connectedChannels(),
  ]);
  const ig = connected.find((c) => c.source === "instagram") ?? connected[0];

  return (
    <CommentBuilder
      returnUrl={returnUrl}
      media={media ? { id: media.id, thumb: mediaPreview(media), caption: media.caption ?? "" } : null}
      initialScope={media ? "specific_media" : "all_media"}
      specific={toScope(own)}
      allMedia={toScope(all)}
      products={products.map((p) => ({
        id: p.id,
        name: p.name,
        price: p.isQuote || p.minPrice === null ? null : formatInr(Number(p.minPrice)),
        url: absUrl(`/p/${encodeURIComponent(p.slug)}`),
      }))}
      account={{ username: ig?.username ?? settings.store_name.toLowerCase().replace(/[^a-z0-9]+/g, ""), avatar: ig ? channelPicture(ig) : null }}
      vars={{ shop: settings.store_name, phone: settings.mobile, website: appUrl() }}
    />
  );
}
