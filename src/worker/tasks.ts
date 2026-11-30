import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import { cancelUnpaidOnlineOrders } from "@/modules/orders/service";
import { refreshOpenShipments } from "@/modules/shipping/service";
import { refreshAllTokens, syncAllMedia } from "@/modules/social/channels";
import { currentAccount, refreshAccount, syncAccountFromEnv, syncSpend } from "@/modules/whatsapp/account";
import { tick as whatsappTick } from "@/modules/whatsapp/campaigns";
import { syncTemplates } from "@/modules/whatsapp/templates";

/**
 * Scheduled jobs. With Redis they run as BullMQ job schedulers (cron in the shop's time zone);
 * without it the worker runs them on simple timers (`every`).
 * Each module (courier, Instagram, WhatsApp) adds its jobs to this list.
 */
export type Task = {
  name: string;
  /** what it does, for the log */
  label: string;
  /** run every this many milliseconds */
  every: number;
  /** cron pattern used instead of `every` when Redis is on, e.g. daily at a quiet hour */
  cron?: string;
  run: () => Promise<string>;
};

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

export const TASKS: Task[] = [
  {
    name: "orders:cancel-unpaid",
    label: "Cancel unpaid online orders and put their stock back",
    every: 10 * MIN,
    async run() {
      const minutes = Number((await getSettings()).unpaid_cancel_minutes);
      if (!minutes) return "switched off (0 minutes)";
      return `cancelled ${await cancelUnpaidOnlineOrders(minutes)}`;
    },
  },
  {
    name: "courier:track",
    label: "Refresh tracking of parcels on their way (in case a courier webhook was missed)",
    every: 2 * 60 * MIN,
    run: refreshOpenShipments,
  },
  {
    name: "meta:refresh-tokens",
    label: "Refresh the Instagram token before it expires",
    every: DAY,
    cron: "10 3 * * *",
    async run() {
      if (!(await getSettings()).feature_instagram) return "Instagram & Facebook switched off";
      return refreshAllTokens();
    },
  },
  {
    name: "meta:sync-media",
    label: "Pull the latest Instagram posts / reels and Facebook Page posts",
    every: 60 * MIN,
    async run() {
      if (!(await getSettings()).feature_instagram) return "Instagram & Facebook switched off";
      return syncAllMedia();
    },
  },
  {
    name: "whatsapp:tick",
    label: "Start scheduled WhatsApp broadcasts, send due messages and refresh their counters",
    every: MIN,
    async run() {
      if (!(await getSettings()).feature_whatsapp) return "WhatsApp switched off";
      return whatsappTick();
    },
  },
  {
    name: "whatsapp:sync",
    label: "Re-connect WhatsApp from .env, refresh the number and sync templates",
    every: DAY,
    cron: "20 3 * * *",
    async run() {
      if (!(await getSettings()).feature_whatsapp) return "WhatsApp switched off";
      const account = await syncAccountFromEnv();
      if (!account || account.status !== "connected") return "not connected";
      await refreshAccount(account);
      const n = await syncTemplates(account);
      await syncSpend(account);
      return `${n} templates`;
    },
  },
  {
    name: "whatsapp:spend",
    label: "Pull the last few days of WhatsApp spend from Meta",
    every: 60 * MIN,
    async run() {
      if (!(await getSettings()).feature_whatsapp) return "WhatsApp switched off";
      const account = await currentAccount();
      if (!account) return "not connected";
      return (await syncSpend(account, 3)) ? "synced" : "Meta not reachable";
    },
  },
  {
    name: "codes:prune",
    label: "Delete expired codes, sign-ins and old notifications",
    every: DAY,
    cron: "15 3 * * *",
    async run() {
      const dayAgo = new Date(Date.now() - DAY);
      const [otp, pairing, resets, sessions, bell] = await Promise.all([
        db.otpCode.deleteMany({ where: { expiresAt: { lt: dayAgo } } }),
        db.mobilePairingCode.deleteMany({ where: { expiresAt: { lt: dayAgo } } }),
        db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: dayAgo } } }),
        db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
        db.adminNotification.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 90 * DAY) } } }),
      ]);
      return `codes ${otp.count + pairing.count}, reset links ${resets.count}, sessions ${sessions.count}, notifications ${bell.count}`;
    },
  },
];
