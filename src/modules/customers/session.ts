import "server-only";
import { redirect } from "next/navigation";
import { currentCustomer } from "@/lib/auth/session";
import { db } from "@/lib/db";

/** The signed-in customer, or a redirect to the login page that comes back to `path`. */
export async function requireCustomer(path = "/account") {
  const customer = await currentCustomer();
  if (!customer) redirect(`/login?next=${encodeURIComponent(path)}`);
  return customer;
}

/** One of the signed-in customer's orders by number, or null. */
export async function ownOrder(customerId: number, number: string) {
  return db.order.findFirst({ where: { number: String(number).slice(0, 20), customerId } });
}

/** Only allow redirects to pages on this site (not //evil.com or the admin panel). */
export function safeNext(next: unknown, fallback = "/account"): string {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") && !n.startsWith("/admin") ? n : fallback;
}
