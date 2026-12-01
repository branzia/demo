import { describe, expect, it } from "vitest";
import { NEEDS_ACTION, ORDER_STATUS, nextStatus, paymentLabel } from "@/modules/orders/status";
import type { DeliveryMethod, OrderStatus } from "@/generated/prisma/enums";

/** Follow "Mark as …" from a status until there is no next step. */
function walk(delivery: DeliveryMethod, from: OrderStatus = "placed"): OrderStatus[] {
  const path: OrderStatus[] = [from];
  for (let s = nextStatus(from, delivery); s; s = nextStatus(s, delivery)) path.push(s);
  return path;
}

describe("order status flow", () => {
  it("takes a pickup order to Ready, then Delivered", () => {
    expect(walk("pickup")).toEqual(["placed", "confirmed", "processing", "ready", "delivered"]);
  });

  it("takes local and courier orders to Shipped, then Delivered", () => {
    expect(walk("local")).toEqual(["placed", "confirmed", "processing", "shipped", "delivered"]);
    expect(walk("courier")).toEqual(["placed", "confirmed", "processing", "shipped", "delivered"]);
  });

  it("goes through proof approval when a proof was sent", () => {
    expect(walk("courier", "proof_sent")).toEqual(["proof_sent", "proof_approved", "confirmed", "processing", "shipped", "delivered"]);
  });

  it("has no next step for finished orders", () => {
    expect(nextStatus("delivered", "courier")).toBeNull();
    expect(nextStatus("cancelled", "pickup")).toBeNull();
  });

  it("has a label for every status and marks the proof-only ones", () => {
    const proofOnly = Object.entries(ORDER_STATUS)
      .filter(([, v]) => v.proofOnly)
      .map(([k]) => k);
    expect(proofOnly).toEqual(["proof_sent", "proof_approved"]);
    for (const s of NEEDS_ACTION) expect(ORDER_STATUS[s].tab).toBe("action");
  });
});

describe("payment label", () => {
  it("shows COD as to collect / collected", () => {
    expect(paymentLabel("cod", "pending")).toBe("COD to collect");
    expect(paymentLabel("cod", "paid")).toBe("COD collected");
  });

  it("shows the payment state for other methods", () => {
    expect(paymentLabel("razorpay", "paid")).toBe("Paid");
    expect(paymentLabel("upi", "pending")).toBe("Pending");
    expect(paymentLabel("razorpay", "failed")).toBe("Payment failed");
    expect(paymentLabel("bank", "refunded")).toBe("Refunded");
  });
});
