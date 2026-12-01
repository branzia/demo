import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyPaymentSignature, verifyWebhookSignature } from "@/modules/payments/razorpay";
import { signedUrl, validSignature } from "@/modules/mobile/api";
import { decrypt, encrypt } from "@/lib/crypto";
import { can } from "@/modules/team/access";

const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

describe("Razorpay signatures", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts the Checkout.js signature made with the key secret", () => {
    vi.stubEnv("RAZORPAY_KEY_SECRET", "rzp_secret");
    const sig = hmac("rzp_secret", "order_123|pay_456");
    expect(verifyPaymentSignature("order_123", "pay_456", sig)).toBe(true);
    expect(verifyPaymentSignature("order_123", "pay_999", sig)).toBe(false);
    expect(verifyPaymentSignature("order_123", "pay_456", "short")).toBe(false);
  });

  it("refuses everything when the key secret is missing", () => {
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    expect(verifyPaymentSignature("order_123", "pay_456", hmac("", "order_123|pay_456"))).toBe(false);
  });

  it("checks webhooks against the raw body", () => {
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "whsec");
    const body = JSON.stringify({ event: "payment.captured" });
    expect(verifyWebhookSignature(body, hmac("whsec", body))).toBe(true);
    expect(verifyWebhookSignature(body + " ", hmac("whsec", body))).toBe(false);
    expect(verifyWebhookSignature(body, "")).toBe(false);
  });
});

describe("mobile app signed links", () => {
  afterEach(() => vi.useRealTimers());

  it("accepts a fresh link and refuses a changed or expired one", () => {
    const url = new URL(signedUrl("https://shop.test", "/api/app/orders/5/invoice", 30));
    expect(validSignature(url)).toBe(true);

    const other = new URL(url);
    other.pathname = "/api/app/orders/6/invoice";
    expect(validSignature(other)).toBe(false);

    const tampered = new URL(url);
    tampered.searchParams.set("expires", String(Number(url.searchParams.get("expires")) + 60));
    expect(validSignature(tampered)).toBe(false);

    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 31 * 60 * 1000);
    expect(validSignature(url)).toBe(false);
  });
});

describe("token encryption", () => {
  it("round-trips a secret and never stores it in plain text", () => {
    const stored = encrypt("EAAG-page-token");
    expect(stored.startsWith("enc:v1:")).toBe(true);
    expect(stored).not.toContain("EAAG");
    expect(decrypt(stored)).toBe("EAAG-page-token");
  });

  it("passes old plain values through and returns null for unreadable ones", () => {
    expect(decrypt("plain-token")).toBe("plain-token");
    expect(decrypt(null)).toBeNull();
    const stored = encrypt("x");
    expect(decrypt(stored.slice(0, -4) + "AAAA")).toBeNull();
  });
});

describe("role permissions", () => {
  it("gives Owners everything and others only what their role lists", () => {
    expect(can({ role: { isOwner: true, permissions: [] } } as never, "settings.edit" as never)).toBe(true);
    const staff = { role: { isOwner: false, permissions: ["orders.view", "orders.edit"] } } as never;
    expect(can(staff, "orders.edit" as never)).toBe(true);
    expect(can(staff, "orders.delete" as never)).toBe(false);
    expect(can(null, "orders.view" as never)).toBe(false);
  });
});
