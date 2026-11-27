import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createSign } from "node:crypto";
import { db } from "@/lib/db";

/**
 * Push notifications to the shop's mobile app through Firebase Cloud Messaging (HTTP v1).
 * Needs a Firebase service-account JSON file: FCM_CREDENTIALS_PATH in .env.
 * Without it nothing is sent, so the website never breaks because push isn't set up.
 */

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

let account: ServiceAccount | null | undefined;
let accessToken: { value: string; expires: number } | null = null;

function serviceAccount(): ServiceAccount | null {
  if (account !== undefined) return account;
  const file = process.env.FCM_CREDENTIALS_PATH;
  account = null;
  if (!file) return account;
  try {
    const full = path.isAbsolute(file) ? file : path.join(process.cwd(), file);
    const json = JSON.parse(fs.readFileSync(full, "utf8")) as Partial<ServiceAccount>;
    if (json.project_id && json.client_email && json.private_key) account = json as ServiceAccount;
    else console.warn("[push] FCM_CREDENTIALS_PATH is not a Firebase service-account file.");
  } catch (e) {
    console.warn("[push] Could not read FCM_CREDENTIALS_PATH:", (e as Error).message);
  }
  return account;
}

export const pushConfigured = () => serviceAccount() !== null;

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/** OAuth access token for FCM, from a JWT signed with the service account's key. Kept for 55 minutes. */
async function token(sa: ServiceAccount): Promise<string> {
  if (accessToken && accessToken.expires > Date.now()) return accessToken.value;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(
    JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }),
  )}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(signature)}` }),
    signal: AbortSignal.timeout(8000),
  });
  const json = (await res.json()) as { access_token?: string; error_description?: string };
  if (!json.access_token) throw new Error(`FCM sign-in failed: ${json.error_description ?? res.status}`);
  accessToken = { value: json.access_token, expires: Date.now() + 55 * 60_000 };
  return json.access_token;
}

export type PushMessage = { title: string; body: string; data?: Record<string, string> };

/** Send to one device. A token the app no longer uses (uninstalled, signed out) is forgotten. */
export async function sendPush(deviceToken: string, msg: PushMessage): Promise<boolean> {
  const sa = serviceAccount();
  if (!sa) return false;
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await token(sa)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: deviceToken,
          notification: { title: msg.title, body: msg.body },
          android: { priority: "high", notification: { channel_id: "default", sound: "default" } },
          apns: { payload: { aps: { sound: "default" } } },
          data: msg.data ?? {},
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return true;
    const text = await res.text();
    if (res.status === 404 || text.includes("UNREGISTERED")) await db.deviceToken.deleteMany({ where: { token: deviceToken } });
    else console.warn(`[push] FCM ${res.status}: ${text.slice(0, 300)}`);
  } catch (e) {
    console.warn("[push] send failed:", (e as Error).message);
  }
  return false;
}

/** Send to every phone of the given admins. */
export async function pushToAdmins(adminIds: number[], msg: PushMessage): Promise<void> {
  if (!adminIds.length || !pushConfigured()) return;
  const devices = await db.deviceToken.findMany({ where: { adminId: { in: adminIds } }, select: { token: true } });
  await Promise.all(devices.map((d) => sendPush(d.token, msg)));
}
