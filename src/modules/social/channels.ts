import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import type { SocialChannel } from "@/generated/prisma/client";
import { DEMO_TOKEN, envCredentials, metaApi, MetaApiError, SOURCES, type Source } from "./meta-api";

/**
 * Keeps the Instagram / Facebook channel rows in step with .env, refreshes the Instagram
 * token and syncs posts.
 *
 * The .env token is the seed: it is copied (encrypted) into social_channels the first time
 * it is seen, fingerprinted in metadata.envHash. From then on the database copy is used and
 * refreshed. A different token or account in .env re-connects; removing it disconnects.
 */

type Meta = { envHash?: string; picture?: string | null; followers?: number | null; mediaCount?: number | null; category?: string | null };

export const channelMeta = (c: Pick<SocialChannel, "metadata">) => (c.metadata ?? {}) as Meta;
export const channelToken = (c: Pick<SocialChannel, "accessToken">) => decrypt(c.accessToken);
/** The demo channel seeded with the demo store: kept as it is and never synced with Meta. */
export const isDemo = (c: Pick<SocialChannel, "accessToken">) => channelToken(c) === DEMO_TOKEN;
export const isConnected = (c: Pick<SocialChannel, "status" | "accessToken"> | null | undefined) => Boolean(c && c.status === "connected" && c.accessToken);

export async function connectedChannel(source: Source) {
  const c = await db.socialChannel.findUnique({ where: { source } });
  return isConnected(c) && channelToken(c!) ? c : null;
}

async function noteError(c: SocialChannel, prefix: string, e: unknown) {
  const err = e instanceof MetaApiError ? e : new MetaApiError(String((e as Error)?.message ?? e));
  await db.socialChannel.update({
    where: { id: c.id },
    data: { lastError: `${prefix}${err.message}`.slice(0, 990), ...(err.isAuthError && { status: "error" }) },
  });
}

export async function syncSource(source: Source) {
  const creds = envCredentials(source);
  const channel = await db.socialChannel.findUnique({ where: { source } });

  if (channel && isDemo(channel)) return channel;
  if (!creds) {
    if (channel && channel.status !== "disconnected") {
      await db.socialChannel.update({ where: { id: channel.id }, data: { status: "disconnected", accessToken: null, tokenExpiresAt: null, lastError: null } });
    }
    return channel;
  }

  const hash = createHash("sha1").update(`${creds.accountId}|${creds.token}`).digest("hex");
  // Already connected with this token (or deauthorized by Meta: stays off until .env changes).
  if (channel && channelMeta(channel).envHash === hash && channelToken(channel)) return channel;

  const data = {
    providerAccountId: creds.accountId,
    webhookId: creds.accountId,
    accessToken: encrypt(creds.token),
    tokenExpiresAt: null,
    status: "connected",
    lastError: null,
    metadata: { envHash: hash },
  };
  const saved = await db.socialChannel.upsert({ where: { source }, create: { source, ...data }, update: data });

  await refreshProfile(saved);
  const fresh = await db.socialChannel.findUniqueOrThrow({ where: { id: saved.id } });
  if (isConnected(fresh)) {
    await subscribe(fresh);
    await syncMedia(fresh);
  }
  return db.socialChannel.findUnique({ where: { id: saved.id } });
}

export async function syncFromEnv() {
  const out: Record<Source, SocialChannel | null> = { instagram: null, facebook: null };
  for (const s of SOURCES) out[s] = await syncSource(s);
  return out;
}

/** Name, username, picture and followers for the dashboard. */
export async function refreshProfile(c: SocialChannel) {
  const token = channelToken(c);
  if (!token || isDemo(c)) return;
  try {
    const p = await metaApi(c.source as Source).profile(c.providerAccountId ?? "", token);
    // Instagram webhooks arrive with the professional account id (user_id) as entry.id.
    const accountId = c.source === "instagram" ? (p.userId ?? c.providerAccountId) : c.providerAccountId;
    await db.socialChannel.update({
      where: { id: c.id },
      data: {
        providerAccountId: accountId,
        webhookId: accountId,
        name: p.name ?? null,
        username: p.username ?? null,
        metadata: { ...channelMeta(c), picture: p.picture ?? null, followers: p.followers ?? null, mediaCount: p.mediaCount ?? null, category: p.category ?? null },
      },
    });
  } catch (e) {
    console.warn(`[meta] ${c.source} profile fetch failed:`, (e as Error).message);
    await noteError(c, "Could not read the account: ", e);
  }
}

export async function subscribe(c: SocialChannel): Promise<boolean> {
  const token = channelToken(c);
  if (!token) return false;
  try {
    await metaApi(c.source as Source).subscribeWebhooks(c.providerAccountId ?? "", token);
    return true;
  } catch (e) {
    await noteError(c, "Webhook subscription failed: ", e);
    return false;
  }
}

/**
 * Instagram long-lived tokens last 60 days; refresh when fewer than 15 are left. A token seeded
 * from .env has no known expiry, so it is refreshed on the first daily run (Meta only refreshes
 * tokens older than 24 hours; a "too new" answer is simply tried again tomorrow).
 */
export async function refreshTokenIfNeeded(c: SocialChannel) {
  if (c.source !== "instagram" || !isConnected(c) || isDemo(c)) return "skipped";
  if (c.tokenExpiresAt && c.tokenExpiresAt.getTime() > Date.now() + 15 * 86_400_000) return "still valid";
  const token = channelToken(c);
  if (!token) return "no token";
  try {
    const t = await metaApi("instagram").refreshToken(token);
    await db.socialChannel.update({ where: { id: c.id }, data: { accessToken: encrypt(t.token), tokenExpiresAt: new Date(Date.now() + t.expiresIn * 1000), lastError: null } });
    return "refreshed";
  } catch (e) {
    console.warn("[meta] Instagram token refresh failed:", (e as Error).message);
    if (e instanceof MetaApiError && e.isAuthError) await noteError(c, "Token refresh failed: ", e);
    return `failed: ${(e as Error).message}`;
  }
}

export async function syncMedia(c: SocialChannel, limit = 50): Promise<number> {
  const token = channelToken(c);
  if (!isConnected(c) || !token) return 0;
  if (isDemo(c)) return db.socialMedia.count({ where: { channelId: c.id } });
  let items;
  try {
    items = await metaApi(c.source as Source).media(c.providerAccountId ?? "", token, limit);
  } catch (e) {
    await noteError(c, "Post sync failed: ", e);
    return 0;
  }
  for (const m of items) {
    const data = {
      channelId: c.id,
      mediaType: m.mediaType?.slice(0, 30) ?? null,
      caption: m.caption,
      mediaUrl: m.mediaUrl,
      thumbnailUrl: m.thumbnailUrl,
      permalink: m.permalink?.slice(0, 500) ?? null,
      postedAt: m.postedAt ? new Date(m.postedAt) : null,
    };
    await db.socialMedia.upsert({ where: { providerMediaId: m.id }, create: { providerMediaId: m.id, ...data }, update: data });
  }
  return items.length;
}

/** Worker jobs. */
export async function refreshAllTokens(): Promise<string> {
  const channels = await db.socialChannel.findMany({ where: { status: "connected" } });
  const out: string[] = [];
  for (const c of channels) out.push(`${c.source}: ${await refreshTokenIfNeeded(c)}`);
  return out.join(", ") || "no channels";
}

export async function syncAllMedia(): Promise<string> {
  await syncFromEnv();
  const channels = await db.socialChannel.findMany({ where: { status: "connected" } });
  const out: string[] = [];
  for (const c of channels) out.push(`${c.source}: ${await syncMedia(c)} posts`);
  return out.join(", ") || "no channels";
}
