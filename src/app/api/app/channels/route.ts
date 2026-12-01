import { db } from "@/lib/db";
import { channelHandle, channelPicture, channelProfileUrl, sourceLabel } from "@/modules/social/admin";
import { isConnected } from "@/modules/social/channels";
import { ago } from "@/components/admin/time";
import { appRoute } from "@/modules/mobile/api";

/**
 * Whether Instagram and the Facebook Page are connected, nothing more.
 * No tokens, messages or comments: those stay in the web admin.
 */
export const GET = appRoute("instagram.view", async () => {
  const rows = await db.socialChannel.findMany({ where: { source: { in: ["instagram", "facebook"] } } });
  const bySource = new Map(rows.map((r) => [r.source, r]));
  return {
    data: ["instagram", "facebook"].map((source) => {
      const c = bySource.get(source);
      const status = !c || c.status === "disconnected" || (c.status === "connected" && !isConnected(c)) || !c.accessToken ? "not_connected" : c.status === "error" || (c.tokenExpiresAt && c.tokenExpiresAt < new Date()) ? "attention" : "connected";
      const linked = c && status !== "not_connected";
      return {
        source,
        label: sourceLabel(source),
        status,
        handle: linked ? channelHandle(c) : null,
        profile_url: linked ? channelProfileUrl(c) : null,
        picture: linked ? channelPicture(c) : null,
        last_activity_human: linked && c.lastWebhookAt ? ago(c.lastWebhookAt) : null,
      };
    }),
  };
});
