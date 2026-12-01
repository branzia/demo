import "server-only";
import { DEMO_CUSTOMER } from "./demo-accounts";

const isDemoInstall = () => process.env.SEED_ON_BUILD?.trim().toLowerCase() === "demo";

/**
 * The public demo fills in the admin sign-in form for visitors, and locks that account's email,
 * password, role and on/off switch so a visitor can't lock everyone else out.
 * It's on when SEED_ON_BUILD=demo (the demo install), using the seeded ADMIN_EMAIL / ADMIN_PASSWORD,
 * or when DEMO_ADMIN_EMAIL and DEMO_ADMIN_PASSWORD are set. Real shops set neither, and nothing changes.
 */
export function demoAdmin(): { email: string; password: string } | null {
  const isDemo = isDemoInstall();
  const email = (process.env.DEMO_ADMIN_EMAIL || (isDemo ? process.env.ADMIN_EMAIL || "admin@example.com" : ""))
    .trim()
    .toLowerCase();
  const password = process.env.DEMO_ADMIN_PASSWORD || (isDemo ? process.env.ADMIN_PASSWORD : "");
  return email && password ? { email, password } : null;
}

export function isDemoAdmin(email: string): boolean {
  return demoAdmin()?.email === email.toLowerCase();
}

/** The seeded demo customer, filled in on the storefront sign-in form of the demo install. */
export function demoCustomer(): { email: string; password: string } | null {
  return isDemoInstall() ? DEMO_CUSTOMER : null;
}

export function isDemoCustomer(email: string | null | undefined): boolean {
  return !!email && demoCustomer()?.email === email.toLowerCase();
}

export const DEMO_LOCKED = "This is the shared demo account, so its email, password and access can't be changed.";

/** The floating style-preview gear is a demo tool: shown on the demo install and in development, never to a real shop's shoppers. */
export function showStylePreview(): boolean {
  return isDemoInstall() || process.env.NODE_ENV === "development";
}
