import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { currentCustomer } from "@/lib/auth/session";

/**
 * Guests can open the thank-you and pay pages of orders placed in this browser.
 * The cookie holds "number.signature" pairs; order numbers alone are guessable.
 */
const COOKIE = "bz_orders";
const KEEP = 10;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set in .env");
  return "dev-only-secret";
}

const sign = (number: string) => createHmac("sha256", secret()).update(`order:${number}`).digest("base64url").slice(0, 32);

function signed(value: string | undefined): string[] {
  return (value ?? "").split("~").flatMap((pair) => {
    const [number, sig] = pair.split(".");
    if (!number || !sig) return [];
    const a = Buffer.from(sig);
    const b = Buffer.from(sign(number));
    return a.length === b.length && timingSafeEqual(a, b) ? [number] : [];
  });
}

/** Remember an order placed in this browser. Server Actions / Route Handlers only. */
export async function rememberOrder(number: string) {
  const jar = await cookies();
  const numbers = [number, ...signed(jar.get(COOKIE)?.value).filter((n) => n !== number)].slice(0, KEEP);
  jar.set(COOKIE, numbers.map((n) => `${n}.${sign(n)}`).join("~"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 86_400,
  });
}

/** The signed-in customer owns it, or it was placed in this browser. */
export async function canViewOrder(order: { number: string; customerId: number | null }): Promise<boolean> {
  const customer = await currentCustomer();
  if (customer && order.customerId === customer.id) return true;
  return signed((await cookies()).get(COOKIE)?.value).includes(order.number);
}
