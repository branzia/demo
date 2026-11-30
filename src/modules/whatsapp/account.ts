import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import type { Prisma, WhatsAppAccount } from "@/generated/prisma/client";
import { envCredentials } from "./config";
import { DEMO_TOKEN, waApi, WhatsAppApiError } from "./api";
import { normalizePhone } from "./phone";

export const accountToken = (a: Pick<WhatsAppAccount, "accessToken">) => decrypt(a.accessToken) ?? "";
export const isDemoAccount = (a: Pick<WhatsAppAccount, "accessToken">) => accountToken(a) === DEMO_TOKEN;

/** The connected number, if any. */
export async function currentAccount(): Promise<WhatsAppAccount | null> {
  return db.whatsAppAccount.findFirst({ where: { status: "connected", accessToken: { not: null } }, orderBy: { id: "desc" } });
}

/** Activity log row. Admin is optional: automatic events have none. */
export async function logActivity(event: string, description: string, opts: { campaignId?: number | null; adminId?: number | null; properties?: Prisma.InputJsonValue } = {}) {
  await db.whatsAppActivityLog.create({
    data: { event, description: description.slice(0, 500), campaignId: opts.campaignId ?? null, adminId: opts.adminId ?? null, properties: opts.properties ?? undefined },
  });
}

/** Copy a new / changed number from .env; disconnect when it's removed. The demo account is left alone. */
export async function syncAccountFromEnv(): Promise<WhatsAppAccount | null> {
  const creds = envCredentials();
  const demo = (await db.whatsAppAccount.findMany({ where: { status: "connected" } })).find(isDemoAccount);
  if (!creds) {
    if (demo) return demo;
    await db.whatsAppAccount.updateMany({ where: { status: { not: "disconnected" } }, data: { status: "disconnected", accessToken: null } });
    return null;
  }
  const hash = createHash("sha256").update(`${creds.wabaId}|${creds.phoneNumberId}|${creds.token}`).digest("hex");
  const existing = await db.whatsAppAccount.findUnique({ where: { phoneNumberId: creds.phoneNumberId } });
  if (existing && existing.envHash === hash && existing.status !== "disconnected") return existing;

  await db.whatsAppAccount.updateMany({ where: { phoneNumberId: { not: creds.phoneNumberId } }, data: { status: "disconnected", accessToken: null } });
  const data = { wabaId: creds.wabaId, accessToken: encrypt(creds.token), status: "connected", envHash: hash, lastError: null };
  const account = await db.whatsAppAccount.upsert({ where: { phoneNumberId: creds.phoneNumberId }, create: { phoneNumberId: creds.phoneNumberId, ...data }, update: data });
  if (await refreshAccount(account)) {
    await subscribeAccount(account);
    const fresh = await db.whatsAppAccount.findUniqueOrThrow({ where: { id: account.id } });
    await logActivity("account_connected", `WhatsApp number connected${fresh.displayPhone ? ` (${fresh.displayPhone})` : ""}`);
  }
  return db.whatsAppAccount.findUnique({ where: { id: account.id } });
}

/** Pull the display number, name, quality rating and messaging limit. */
export async function refreshAccount(account: WhatsAppAccount): Promise<boolean> {
  try {
    const p = await waApi.phoneNumber(account.phoneNumberId, accountToken(account));
    const display = (p.display_phone_number as string) ?? account.displayPhone;
    // broadcasts are India-only: a business number outside India can't send
    const indian = normalizePhone(display) !== null;
    await db.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        displayPhone: display,
        verifiedName: (p.verified_name as string) ?? account.verifiedName,
        qualityRating: (p.quality_rating as string) ?? account.qualityRating,
        messagingLimitTier: (p.messaging_limit_tier as string) ?? account.messagingLimitTier,
        nameStatus: (p.name_status as string) ?? account.nameStatus,
        metadata: { ...((account.metadata as object) ?? {}), throughput: ((p.throughput as { level?: string })?.level as string) ?? null },
        status: indian ? "connected" : "error",
        lastError: indian ? null : "Only an Indian WhatsApp number can send broadcasts",
        lastSyncedAt: new Date(),
      },
    });
    return indian;
  } catch (e) {
    const err = e instanceof WhatsAppApiError ? e : new WhatsAppApiError(String(e));
    console.warn("[whatsapp] account refresh failed:", err.errorCode, err.message);
    await db.whatsAppAccount.update({ where: { id: account.id }, data: { status: err.isAuthError ? "error" : account.status, lastError: err.friendly } });
    return false;
  }
}

export async function subscribeAccount(account: WhatsAppAccount): Promise<boolean> {
  try {
    await waApi.subscribeApp(account.wabaId, accountToken(account));
    return true;
  } catch (e) {
    console.warn("[whatsapp] app subscription failed:", (e as Error).message);
    return false;
  }
}

const istDay = (unix: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(unix * 1000));

/** What Meta billed for the last `days` days into whatsapp_daily_spend (overwrites the same days). */
export async function syncSpend(account: WhatsAppAccount, days = 35): Promise<boolean> {
  if (isDemoAccount(account)) return true;
  let points;
  try {
    const now = Math.floor(Date.now() / 1000);
    points = await waApi.pricingAnalytics(account.wabaId, accountToken(account), now - days * 86400, now);
  } catch (e) {
    console.warn("[whatsapp] spend sync failed:", (e as Error).message);
    return false;
  }
  const rows = new Map<string, { volume: number; cost: number }>();
  for (const p of points) {
    const key = `${istDay(Number(p.start ?? 0))}|${String(p.pricing_category ?? "unknown").toLowerCase()}`;
    const r = rows.get(key) ?? { volume: 0, cost: 0 };
    r.volume += Number(p.volume ?? 0);
    r.cost += Number(p.cost ?? 0);
    rows.set(key, r);
  }
  for (const [key, r] of rows) {
    const [day, pricingCategory] = key.split("|");
    const data = { volume: r.volume, cost: Math.round(r.cost * 10000) / 10000 };
    await db.whatsAppDailySpend.upsert({ where: { day_pricingCategory: { day: new Date(`${day}T00:00:00Z`), pricingCategory } }, create: { day: new Date(`${day}T00:00:00Z`), pricingCategory, ...data }, update: data });
  }
  return true;
}
