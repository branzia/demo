import "server-only";

/**
 * Graph API calls for Instagram (graph.instagram.com, Instagram Login) and Facebook Pages
 * (graph.facebook.com). Account ids and tokens come from .env through ./channels.ts.
 */

export type Source = "instagram" | "facebook";
export const SOURCES: Source[] = ["instagram", "facebook"];
export const isSource = (s: string): s is Source => s === "instagram" || s === "facebook";

const VERSION = () => process.env.META_GRAPH_VERSION || "v23.0";

export class MetaApiError extends Error {
  constructor(
    message: string,
    public code = 0,
    public subcode = 0,
    public status = 0,
  ) {
    super(message);
  }
  /** The token is dead (expired, revoked, password changed). */
  get isAuthError() {
    return [190, 102, 463, 467].includes(this.code);
  }
  /** Outside the 24-hour window, or the person can't receive messages. */
  get isWindowError() {
    return [10, 551].includes(this.code) || [2018278, 2534022, 2018001].includes(this.subcode);
  }
}

type Json = Record<string, unknown>;

/** Token of the seeded demo channel (npm run db:seed:demo): calls "succeed" without reaching Meta. */
export const DEMO_TOKEN = "demo-token";

async function call(method: string, url: string, opts: { json?: unknown; form?: Record<string, string>; timeout?: number } = {}): Promise<Json> {
  if (url.includes(`access_token=${DEMO_TOKEN}`) || opts.form?.access_token === DEMO_TOKEN) {
    const id = `demo_${Date.now()}`;
    return { id, message_id: id, success: true, data: [] };
  }
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: opts.json !== undefined ? { "Content-Type": "application/json" } : opts.form ? { "Content-Type": "application/x-www-form-urlencoded" } : undefined,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.form ? new URLSearchParams(opts.form) : undefined,
      signal: AbortSignal.timeout(opts.timeout ?? 15_000),
    });
  } catch (e) {
    throw new MetaApiError(`Meta is not reachable: ${(e as Error).message}`);
  }
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const err = (json.error ?? {}) as { message?: string; code?: number; error_subcode?: number };
    throw new MetaApiError(err.message || `Meta API error ${res.status}`, Number(err.code ?? 0), Number(err.error_subcode ?? 0), res.status);
  }
  return json;
}

const qs = (params: Record<string, string | number | undefined | null>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)])).toString();

export type QuickReply = { title: string; payload: string };
export type CardButton = { type: "web_url"; url: string; title: string };
export type MediaItem = { id: string; caption: string | null; mediaType: string | null; mediaUrl: string | null; thumbnailUrl: string | null; permalink: string | null; postedAt: string | null };
export type Profile = { id?: string; userId?: string; name?: string | null; username?: string | null; picture?: string | null; followers?: number | null; mediaCount?: number | null; category?: string | null };

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

function channelApi(source: Source) {
  const base = () => `https://graph.${source === "instagram" ? "instagram" : "facebook"}.com/${VERSION()}`;
  const messagesUrl = (accountId: string, token: string) => `${base()}/${source === "instagram" ? accountId : "me"}/messages?access_token=${encodeURIComponent(token)}`;

  return {
    async sendText(accountId: string, token: string, recipientId: string, text: string, quickReplies: QuickReply[] = []) {
      const message: Json = { text: cut(text, 1000) };
      if (quickReplies.length) message.quick_replies = quickReplies.slice(0, 13).map((q) => ({ content_type: "text", title: cut(q.title, 20), payload: q.payload }));
      return call("POST", messagesUrl(accountId, token), { json: { recipient: { id: recipientId }, message } });
    },

    /** Product card: image, title, subtitle and up to 3 buttons. */
    async sendCard(accountId: string, token: string, recipientId: string, card: { title: string; subtitle?: string | null; imageUrl?: string | null; buttons: CardButton[] }) {
      const element: Json = { title: cut(card.title, 80) };
      if (card.subtitle) element.subtitle = cut(card.subtitle, 80);
      if (card.imageUrl) element.image_url = card.imageUrl;
      if (card.buttons.length) element.buttons = card.buttons.slice(0, 3);
      return call("POST", messagesUrl(accountId, token), {
        json: { recipient: { id: recipientId }, message: { attachment: { type: "template", payload: { template_type: "generic", elements: [element] } } } },
      });
    },

    /** A DM to the person who commented (one per comment, within 7 days). */
    async privateReply(accountId: string, token: string, commentId: string, text: string) {
      return call("POST", messagesUrl(accountId, token), { json: { recipient: { comment_id: commentId }, message: { text: cut(text, 1000) } } });
    },

    async replyToComment(commentId: string, token: string, text: string) {
      return call("POST", `${base()}/${commentId}/${source === "instagram" ? "replies" : "comments"}`, { form: { message: text, access_token: token } });
    },

    async hideComment(commentId: string, token: string, hide = true) {
      return call("POST", `${base()}/${commentId}`, { form: { [source === "instagram" ? "hide" : "is_hidden"]: hide ? "true" : "false", access_token: token } });
    },

    async deleteComment(commentId: string, token: string) {
      return call("DELETE", `${base()}/${commentId}?access_token=${encodeURIComponent(token)}`);
    },

    async markSeen(accountId: string, token: string, recipientId: string) {
      try {
        await call("POST", messagesUrl(accountId, token), { json: { recipient: { id: recipientId }, sender_action: "mark_seen" }, timeout: 5000 });
      } catch {
        // cosmetic only
      }
    },

    async profile(accountId: string, token: string): Promise<Profile> {
      if (source === "instagram") {
        const p = await call("GET", `${base()}/me?${qs({ fields: "id,user_id,username,name,profile_picture_url,followers_count,media_count", access_token: token })}`);
        return { id: p.id as string, userId: p.user_id ? String(p.user_id) : undefined, name: (p.name as string) ?? null, username: (p.username as string) ?? null, picture: (p.profile_picture_url as string) ?? null, followers: (p.followers_count as number) ?? null, mediaCount: (p.media_count as number) ?? null };
      }
      const p = await call("GET", `${base()}/${accountId}?${qs({ fields: "id,name,username,category,followers_count,picture{url}", access_token: token })}`);
      return { id: p.id as string, name: (p.name as string) ?? null, username: (p.username as string) ?? (p.name as string) ?? null, picture: ((p.picture as Json)?.data as Json)?.url as string ?? null, followers: (p.followers_count as number) ?? null, category: (p.category as string) ?? null };
    },

    async contactProfile(userId: string, token: string): Promise<{ name?: string; username?: string; picture?: string }> {
      if (source === "instagram") {
        const p = await call("GET", `${base()}/${userId}?${qs({ fields: "name,username,profile_pic", access_token: token })}`, { timeout: 10_000 });
        return { name: (p.name as string) || undefined, username: (p.username as string) || undefined, picture: (p.profile_pic as string) || undefined };
      }
      const p = await call("GET", `${base()}/${userId}?${qs({ fields: "first_name,last_name,profile_pic", access_token: token })}`, { timeout: 10_000 });
      return { name: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || undefined, picture: (p.profile_pic as string) || undefined };
    },

    async media(accountId: string, token: string, limit = 50): Promise<MediaItem[]> {
      if (source === "instagram") {
        const page = await call("GET", `${base()}/${accountId}/media?${qs({ fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp", access_token: token, limit })}`, { timeout: 20_000 });
        return ((page.data as Json[]) ?? []).map((m) => ({
          id: String(m.id),
          caption: (m.caption as string) ?? null,
          mediaType: (m.media_type as string) ?? null,
          mediaUrl: (m.media_url as string) ?? null,
          thumbnailUrl: (m.thumbnail_url as string) ?? null,
          permalink: (m.permalink as string) ?? null,
          postedAt: (m.timestamp as string) ?? null,
        }));
      }
      const page = await call("GET", `${base()}/${accountId}/posts?${qs({ fields: "id,message,created_time,permalink_url,full_picture,attachments{media_type}", access_token: token, limit })}`, { timeout: 20_000 });
      return ((page.data as Json[]) ?? []).map((m) => ({
        id: String(m.id),
        caption: (m.message as string) ?? null,
        mediaType: String((((m.attachments as Json)?.data as Json[])?.[0]?.media_type as string) ?? "POST").toUpperCase(),
        mediaUrl: (m.full_picture as string) ?? null,
        thumbnailUrl: null,
        permalink: (m.permalink_url as string) ?? null,
        postedAt: (m.created_time as string) ?? null,
      }));
    },

    async subscribeWebhooks(accountId: string, token: string) {
      return source === "instagram"
        ? call("POST", `${base()}/me/subscribed_apps`, { form: { subscribed_fields: "comments,messages,messaging_postbacks", access_token: token } })
        : call("POST", `${base()}/${accountId}/subscribed_apps`, { form: { subscribed_fields: "feed,messages,messaging_postbacks", access_token: token } });
    },

    /** Conversation starters shown when someone opens a new chat. */
    async setIceBreakers(token: string, starters: { question: string; payload: string }[]) {
      const url = `${base()}/me/messenger_profile?access_token=${encodeURIComponent(token)}`;
      if (!starters.length) return call("DELETE", url, { json: { fields: ["ice_breakers"] } });
      return call("POST", url, {
        json: {
          ...(source === "instagram" ? { platform: "instagram" } : { get_started: { payload: "GET_STARTED" } }),
          ice_breakers: [{ locale: "default", call_to_actions: starters }],
        },
      });
    },

    /** Instagram long-lived tokens last 60 days and can be refreshed once they are a day old. */
    async refreshToken(token: string): Promise<{ token: string; expiresIn: number }> {
      const json = await call("GET", `https://graph.instagram.com/refresh_access_token?${qs({ grant_type: "ig_refresh_token", access_token: token })}`);
      return { token: String(json.access_token), expiresIn: Number(json.expires_in ?? 5_184_000) };
    },
  };
}

export const metaApi = (source: Source) => channelApi(source);

/** Account id + token from .env, or null when that channel isn't set up. */
export function envCredentials(source: Source): { accountId: string; token: string } | null {
  const [id, token] =
    source === "instagram" ? [process.env.INSTAGRAM_ACCOUNT_ID, process.env.INSTAGRAM_ACCESS_TOKEN] : [process.env.FACEBOOK_PAGE_ID, process.env.FACEBOOK_PAGE_ACCESS_TOKEN];
  return id?.trim() && token?.trim() ? { accountId: id.trim(), token: token.trim() } : null;
}

/** Secret Meta signs webhooks and signed requests with. */
export const appSecret = (source: Source) => (source === "instagram" ? process.env.INSTAGRAM_APP_SECRET : process.env.FACEBOOK_APP_SECRET) || "";
export const verifyToken = () => process.env.META_WEBHOOK_VERIFY_TOKEN || "";
