import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import * as z from "zod";

const PayloadSchema = z.object({
  id: z.number().int().positive(),
  email: z.email().max(191),
});

function signingSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return secret;
}

export function createNewsletterUnsubscribeToken(id: number, email: string) {
  const payload = Buffer.from(JSON.stringify({ id, email })).toString("base64url");
  const signature = createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readNewsletterUnsubscribeToken(token: string) {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;

  const expected = createHmac("sha256", signingSecret()).update(payload).digest();
  const supplied = Buffer.from(signature, "base64url");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const parsed = PayloadSchema.safeParse(decoded);
  return parsed.success ? { ...parsed.data, email: parsed.data.email.toLowerCase() } : null;
}
