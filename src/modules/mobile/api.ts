import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/auth/tokens";
import { can, type AdminWithRole } from "@/modules/team/access";
import type { Permission } from "@/modules/team/permissions";

/**
 * Shop owner mobile app API (/api/app/...). The app signs in by scanning the QR code in
 * Settings → Mobile app and then sends `Authorization: Bearer <token>` (an ApiToken, hash only).
 * Every endpoint checks the admin is still active and has the section's permission.
 */

export type AppContext = { admin: AdminWithRole; token: { id: number }; request: Request };

export class ApiError extends Error {
  constructor(public status: number, message: string, public errors?: Record<string, string[] | undefined>) {
    super(message);
  }
}

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** The admin behind the bearer token, or null. Notes when the token was last used (every 5 minutes at most). */
export async function bearerAdmin(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return null;
  const row = await db.apiToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { admin: { include: { role: true } } } });
  if (!row || (row.expiresAt && row.expiresAt < new Date()) || !row.admin.isActive) return null;
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 300_000) {
    await db.apiToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => null);
  }
  return { admin: row.admin, token: { id: row.id } };
}

/**
 * Wrap an /api/app handler: bearer sign-in, the permission check, and JSON errors
 * (401 signed out, 403 not allowed, 404, 422 with field errors).
 */
export function appRoute<P = Record<string, string>>(
  permission: Permission | null,
  handler: (ctx: AppContext, params: P) => Promise<Response | unknown>,
) {
  return async (request: Request, route?: { params: Promise<P> }) => {
    try {
      const auth = await bearerAdmin(request);
      if (!auth) return json({ message: "Sign in again." }, 401);
      if (permission && !can(auth.admin, permission)) return json({ message: "Your role doesn't allow this." }, 403);
      const out = await handler({ ...auth, request }, (route ? await route.params : {}) as P);
      return out instanceof Response ? out : json(out);
    } catch (e) {
      if (e instanceof ApiError) return json({ message: e.message, ...(e.errors && { errors: e.errors }) }, e.status);
      throw e;
    }
  };
}

/** Parse a JSON (or form) body against a schema; 422 with field errors when it doesn't fit. */
export async function body<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown = {};
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) raw = await request.json();
    else if (type.includes("form")) raw = Object.fromEntries(await request.formData());
  } catch {
    throw new ApiError(422, "The request body is not valid JSON.");
  }
  const parsed = schema.safeParse(raw ?? {});
  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>;
    throw new ApiError(422, Object.values(errors).flat()[0] ?? "Check the details.", errors);
  }
  return parsed.data;
}

export const intParam = (v: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(404, "Not found.");
  return n;
};

/** Pagination from ?page= (1-based). */
export function paging(url: URL, perPage: number) {
  const page = Math.max(1, Math.min(10_000, Number(url.searchParams.get("page")) || 1));
  return { page, skip: (page - 1) * perPage, take: perPage };
}

export const meta = (page: number, perPage: number, total: number) => ({ page, last_page: Math.max(1, Math.ceil(total / perPage)), total });

/** Refresh the admin pages after the app changes something. */
export function refreshAdmin(orderId?: number) {
  revalidatePath("/admin", "layout");
  if (orderId) revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/account", "layout");
}

// ───────── Signed links (invoice / proof files the app opens in a browser or viewer) ─────────

function signature(path: string, expires: number): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return createHmac("sha256", `app-link:${secret}`).update(`${path}|${expires}`).digest("base64url");
}

/** A link that works without the token for `minutes` (like Laravel's temporarySignedRoute). */
export function signedUrl(origin: string, path: string, minutes = 30): string {
  const expires = Math.floor(Date.now() / 1000) + minutes * 60;
  return `${origin}${path}?expires=${expires}&signature=${signature(path, expires)}`;
}

export function validSignature(url: URL): boolean {
  const expires = Number(url.searchParams.get("expires"));
  const given = url.searchParams.get("signature") ?? "";
  if (!expires || expires < Date.now() / 1000) return false;
  const a = Buffer.from(signature(url.pathname, expires));
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}
