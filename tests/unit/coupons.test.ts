import { beforeEach, describe, expect, it } from "vitest";
import type { Coupon } from "@/generated/prisma/client";
import type { Translator } from "@/modules/storefront/i18n";
import { couponDiscount, couponState, describeCoupon, normalizePhone, validateCoupon } from "@/modules/coupons/service";
import { db } from "../support/db-stub";

const t = ((key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${JSON.stringify(vars)}` : key)) as unknown as Translator;

function coupon(over: Partial<Record<keyof Coupon, unknown>> = {}): Coupon {
  return {
    id: 1,
    code: "SAVE10",
    description: null,
    type: "percent",
    value: 10,
    maxDiscount: null,
    minOrder: null,
    categoryIds: null,
    firstOrderOnly: false,
    perCustomer: null,
    usageLimit: null,
    startsAt: null,
    expiresAt: null,
    isActive: true,
    isPublic: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  } as unknown as Coupon;
}

describe("coupon discount", () => {
  it("takes a percentage, rounded to the rupee", () => {
    expect(couponDiscount(coupon({ value: 10 }), 1999, 50)).toEqual({ discount: 200, freeDelivery: false });
  });

  it("caps a percentage at the maximum discount", () => {
    expect(couponDiscount(coupon({ value: 20, maxDiscount: 300 }), 5000, 0).discount).toBe(300);
  });

  it("never takes more than the order is worth for a fixed amount", () => {
    expect(couponDiscount(coupon({ type: "fixed", value: 250 }), 1000, 0).discount).toBe(250);
    expect(couponDiscount(coupon({ type: "fixed", value: 250 }), 180, 0).discount).toBe(180);
  });

  it("gives the delivery fee back for free delivery", () => {
    expect(couponDiscount(coupon({ type: "free_delivery" }), 1000, 80)).toEqual({ discount: 80, freeDelivery: true });
    expect(couponDiscount(coupon({ type: "free_delivery" }), 1000, 0)).toEqual({ discount: 0, freeDelivery: true });
  });
});

describe("coupon state", () => {
  const today = "2026-06-15";
  it("works out Active / Disabled / Expired / Scheduled / Used up", () => {
    expect(couponState(coupon(), 0, today)).toBe("Active");
    expect(couponState(coupon({ isActive: false }), 0, today)).toBe("Disabled");
    expect(couponState(coupon({ expiresAt: new Date("2026-06-14") }), 0, today)).toBe("Expired");
    expect(couponState(coupon({ expiresAt: new Date("2026-06-15") }), 0, today)).toBe("Active"); // valid through its last day
    expect(couponState(coupon({ startsAt: new Date("2026-06-16") }), 0, today)).toBe("Scheduled");
    expect(couponState(coupon({ usageLimit: 5 }), 5, today)).toBe("Used up");
    expect(couponState(coupon({ usageLimit: 5 }), 4, today)).toBe("Active");
  });
});

describe("coupon description", () => {
  it("describes the rules in one line", () => {
    expect(describeCoupon(coupon({ value: 12, maxDiscount: 2000, minOrder: 3000 }), ["Fashion"])).toBe("12% off (up to ₹2,000) on Fashion · min. order ₹3,000");
    expect(describeCoupon(coupon({ value: 7.5 }))).toBe("7.5% off");
    expect(describeCoupon(coupon({ type: "fixed", value: 150 }))).toBe("₹150 off");
    expect(describeCoupon(coupon({ type: "free_delivery" }))).toBe("Free delivery");
  });
});

describe("normalizePhone", () => {
  it("keeps the last 10 digits", () => {
    expect(normalizePhone("+91 98765-43210")).toBe("9876543210");
    expect(normalizePhone("098765 43210")).toBe("9876543210");
    expect(normalizePhone(null)).toBe("");
  });
});

describe("validateCoupon", () => {
  const items = [
    { categoryId: 1, price: 1500 },
    { categoryId: 2, price: 500 },
    { categoryId: 3, price: null }, // ask-for-price item
  ];

  beforeEach(() => {
    db.coupon.findUnique.mockReset();
    db.order.groupBy.mockReset().mockResolvedValue([]);
    db.order.count.mockReset().mockResolvedValue(0);
    db.category.findMany.mockReset().mockResolvedValue([]);
  });

  it("asks for a code when it is blank, and rejects unknown codes", async () => {
    expect(await validateCoupon(t, "  ", items, 0, {})).toMatchObject({ ok: false, message: "coupon_enter" });
    db.coupon.findUnique.mockResolvedValue(null);
    expect(await validateCoupon(t, "nope", items, 0, {})).toMatchObject({ ok: false, message: "coupon_invalid" });
    expect(db.coupon.findUnique).toHaveBeenCalledWith({ where: { code: "NOPE" } });
  });

  it("applies a valid percentage coupon to the priced items", async () => {
    db.coupon.findUnique.mockResolvedValue(coupon({ value: 10 }));
    const r = await validateCoupon(t, "save10", items, 60, { customerId: 7 });
    expect(r).toMatchObject({ ok: true, discount: 200, freeDelivery: false, description: "10% off" });
  });

  it("refuses disabled and used-up coupons", async () => {
    db.coupon.findUnique.mockResolvedValue(coupon({ isActive: false }));
    expect((await validateCoupon(t, "SAVE10", items, 0, {})).message).toBe("coupon_disabled");

    db.coupon.findUnique.mockResolvedValue(coupon({ usageLimit: 3 }));
    db.order.groupBy.mockResolvedValue([{ couponCode: "SAVE10", _count: 3 }]);
    expect((await validateCoupon(t, "SAVE10", items, 0, {})).message).toBe("coupon_used_up");
  });

  it("checks the minimum order against the eligible items only", async () => {
    db.coupon.findUnique.mockResolvedValue(coupon({ minOrder: 2500 }));
    expect((await validateCoupon(t, "SAVE10", items, 0, {})).message).toBe(`coupon_min_order {"more":"₹500","min":"₹2,500"}`);
  });

  it("limits a coupon to its categories", async () => {
    db.coupon.findUnique.mockResolvedValue(coupon({ categoryIds: [2] }));
    db.category.findMany.mockResolvedValue([{ name: "Books" }]);
    const r = await validateCoupon(t, "SAVE10", items, 0, {});
    expect(r).toMatchObject({ ok: true, discount: 50, description: "10% off on Books" });

    db.coupon.findUnique.mockResolvedValue(coupon({ categoryIds: [9] }));
    db.category.findMany.mockResolvedValue([{ name: "Toys" }]);
    expect((await validateCoupon(t, "SAVE10", items, 0, {})).message).toBe(`coupon_only_cats {"cats":"Toys"}`);
  });

  it("allows first-order coupons only for customers with no orders", async () => {
    db.coupon.findUnique.mockResolvedValue(coupon({ firstOrderOnly: true }));
    db.order.count.mockResolvedValue(1);
    expect((await validateCoupon(t, "SAVE10", items, 0, { phone: "+91 98765 43210" })).message).toBe("coupon_first_only");
    expect(db.order.count).toHaveBeenCalledWith({ where: { status: { not: "cancelled" }, OR: [{ phone: "9876543210" }] } });
  });

  it("limits uses per customer", async () => {
    db.coupon.findUnique.mockResolvedValue(coupon({ perCustomer: 1 }));
    db.order.count.mockResolvedValue(1);
    expect((await validateCoupon(t, "SAVE10", items, 0, { customerId: 7 })).message).toBe("coupon_already_used");
  });

  it("reports the delivery saved by a free-delivery coupon", async () => {
    db.coupon.findUnique.mockResolvedValue(coupon({ type: "free_delivery" }));
    const r = await validateCoupon(t, "SAVE10", items, 80, {});
    expect(r).toMatchObject({ ok: true, discount: 80, freeDelivery: true, message: `coupon_free_delivery_saved {"amount":"₹80"}` });
  });
});
