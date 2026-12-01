import "server-only";
import { db } from "@/lib/db";
import { hashToken, newToken } from "@/lib/auth/tokens";

/**
 * QR sign-in for the shop app. Admin → Settings → Mobile app shows a one-time code (2 minutes)
 * as `<scheme>://pair?code=…&host=…`; the app posts it to /api/app/pair and gets a bearer token.
 * The app never handles a password.
 */
export const PAIRING_SECONDS = 120;

/** The app's deep-link scheme (SHOP_APP_SCHEME in .env). */
export const appScheme = () => (process.env.SHOP_APP_SCHEME || "branziastore").trim();

export async function createPairingCode(adminId: number) {
  // only the newest code works
  await db.mobilePairingCode.deleteMany({ where: { adminId, consumedAt: null } });
  return db.mobilePairingCode.create({
    data: { adminId, code: newToken(36), expiresAt: new Date(Date.now() + PAIRING_SECONDS * 1000) },
  });
}

export const qrPayload = (code: string, origin: string) => `${appScheme()}://pair?code=${code}&host=${encodeURIComponent(origin)}`;

/** Use up a code and return its admin, or null when it's unknown, expired or used. */
export async function consumePairingCode(code: string) {
  const now = new Date();
  // only one caller can flip consumedAt, so a code can't be used twice
  const { count } = await db.mobilePairingCode.updateMany({ where: { code, consumedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now } });
  if (!count) return null;
  const row = await db.mobilePairingCode.findUnique({ where: { code }, include: { admin: { include: { role: true } } } });
  return row?.admin ?? null;
}

/** A new bearer token for the app. Returns the plain token once; only its hash is stored. */
export async function issueAppToken(adminId: number, device: string) {
  const token = newToken();
  await db.apiToken.create({ data: { adminId, name: `shop-app:${device}`.slice(0, 100), tokenHash: hashToken(token) } });
  return token;
}

export const deviceName = (tokenName: string) => tokenName.replace(/^shop-app:/, "") || "Phone";
