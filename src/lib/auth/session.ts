import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";
import { SessionKind } from "@/generated/prisma/enums";
import { hashToken, newToken } from "./tokens";

/** Cookie names. Admins and customers have separate sessions. */
export const SESSION_COOKIE = { ADMIN: "bz_admin", CUSTOMER: "bz_session" } as const;

const SESSION_DAYS = { ADMIN: 7, CUSTOMER: 30 } as const;

type Kind = keyof typeof SessionKind;

/** Start a session and set its httpOnly cookie. Call from a Server Action or Route Handler. */
export async function createSession(kind: Kind, userId: number, remember = true): Promise<void> {
  const token = newToken();
  // "Remember me" off: the cookie ends with the browser session and the session row after 12 hours.
  const expiresAt = new Date(Date.now() + (remember ? SESSION_DAYS[kind] * 86_400_000 : 12 * 3_600_000));
  const h = await headers();

  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      kind,
      adminId: kind === "ADMIN" ? userId : null,
      customerId: kind === "CUSTOMER" ? userId : null,
      ip: (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 45) || null,
      userAgent: h.get("user-agent")?.slice(0, 500) ?? null,
      expiresAt,
    },
  });

  (await cookies()).set(SESSION_COOKIE[kind], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember && { expires: expiresAt }),
  });
}

/** The session row behind the cookie, or null when missing / expired. */
async function readSession(kind: Kind) {
  const token = (await cookies()).get(SESSION_COOKIE[kind])?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!session || session.kind !== kind || session.expiresAt < new Date()) return null;
  return session;
}

/** End the current session and clear its cookie. */
export async function destroySession(kind: Kind): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE[kind])?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(SESSION_COOKIE[kind]);
}

/** End every session of one admin or customer (after a password change or deactivation). */
export async function destroyAllSessions(kind: Kind, userId: number): Promise<void> {
  await db.session.deleteMany({ where: kind === "ADMIN" ? { adminId: userId } : { customerId: userId } });
}

/** The signed-in, active admin with their role, or null. Cached per request. */
export const currentAdmin = cache(async () => {
  const session = await readSession("ADMIN");
  if (!session?.adminId) return null;
  const admin = await db.admin.findUnique({ where: { id: session.adminId }, include: { role: true } });
  return admin?.isActive ? admin : null;
});

/** The signed-in, active customer, or null. Cached per request. */
export const currentCustomer = cache(async () => {
  const session = await readSession("CUSTOMER");
  if (!session?.customerId) return null;
  const customer = await db.customer.findUnique({ where: { id: session.customerId } });
  return customer?.isActive ? customer : null;
});
