import { describe, expect, it } from "vitest";
import { checkCod } from "@/modules/checkout/cod";

const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const rules = {
  cod_enabled: true,
  cod_methods: ["local", "courier"],
  cod_min: 200,
  cod_max: 15000,
  cod_pincodes: "",
  cod_fee: 40,
};

describe("Cash on Delivery rules", () => {
  it("allows COD and adds the fee when every rule passes", () => {
    expect(checkCod(rules, t, "courier", 1200, "600001")).toEqual({ ok: true, reason: "", fee: 40 });
  });

  it("is refused when switched off", () => {
    expect(checkCod({ ...rules, cod_enabled: false }, t, "courier", 1200, null)).toMatchObject({ ok: false, reason: "cod_unavailable", fee: 0 });
  });

  it("is refused for delivery methods it isn't allowed on", () => {
    expect(checkCod(rules, t, "pickup", 1200, null).reason).toBe("cod_pickup");
    expect(checkCod({ ...rules, cod_methods: ["local"] }, t, "courier", 1200, null).reason).toBe("cod_not_for_method");
  });

  it("checks the minimum and maximum order value", () => {
    expect(checkCod(rules, t, "local", 199, null).reason).toBe(`cod_min {"amount":"₹200"}`);
    expect(checkCod(rules, t, "local", 200, null).ok).toBe(true);
    expect(checkCod(rules, t, "local", 15000, null).ok).toBe(true);
    expect(checkCod(rules, t, "local", 15001, null).reason).toBe(`cod_max {"amount":"₹15,000"}`);
  });

  it("treats a blank min / max as no limit", () => {
    expect(checkCod({ ...rules, cod_min: 0, cod_max: 0 }, t, "local", 1, null).ok).toBe(true);
    expect(checkCod({ ...rules, cod_min: 0, cod_max: 0 }, t, "local", 999999, null).ok).toBe(true);
  });

  it("only allows the listed pincodes when a list is set", () => {
    const pins = { ...rules, cod_pincodes: "600001, 600002\n600003" };
    expect(checkCod(pins, t, "courier", 1000, "600002").ok).toBe(true);
    expect(checkCod(pins, t, "courier", 1000, " 600003 ").ok).toBe(true);
    expect(checkCod(pins, t, "courier", 1000, "110001").reason).toBe(`cod_pincode {"pin":"110001"}`);
    // pincode not known yet (pickup, or before the address is filled in): not blocked
    expect(checkCod(pins, t, "courier", 1000, null).ok).toBe(true);
  });
});
