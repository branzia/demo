import { describe, expect, it } from "vitest";
import {
  addOnsFor,
  describeVariant,
  discountPercentFor,
  formatInr,
  normalizeDiscounts,
  optionCombinations,
  unitPriceFor,
  variantKey,
} from "@/modules/catalog/pricing";

describe("quantity discounts", () => {
  const tiers = [
    { minQty: 50, percent: 10 },
    { minQty: 10, percent: 5 },
  ];

  it("cleans, dedupes and sorts the tier list", () => {
    expect(
      normalizeDiscounts([
        { minQty: 10, percent: 5 },
        { minQty: 10, percent: 8 }, // duplicate minQty: first one wins
        { minQty: 1, percent: 3 }, // minQty is at least 2
        { minQty: 20, percent: 0 }, // no discount: dropped
        { minQty: 30, percent: 95 }, // capped at 90%
        { minQty: Number.NaN, percent: 5 },
      ]),
    ).toEqual([
      { minQty: 2, percent: 3 },
      { minQty: 10, percent: 5 },
      { minQty: 30, percent: 90 },
    ]);
  });

  it("uses the highest tier the quantity reaches", () => {
    expect(discountPercentFor(tiers, 1)).toBe(0);
    expect(discountPercentFor(tiers, 9)).toBe(0);
    expect(discountPercentFor(tiers, 10)).toBe(5);
    expect(discountPercentFor(tiers, 49)).toBe(5);
    expect(discountPercentFor(tiers, 50)).toBe(10);
    expect(discountPercentFor(tiers, 500)).toBe(10);
    expect(discountPercentFor([], 100)).toBe(0);
  });

  it("works out the unit price with add-ons, rounded to paise", () => {
    expect(unitPriceFor(499, 0, tiers, 1)).toBe(499);
    expect(unitPriceFor(499, 0, tiers, 10)).toBe(474.05);
    expect(unitPriceFor(499, 50, tiers, 50)).toBe(494.1);
    expect(unitPriceFor(33.33, 0, [{ minQty: 2, percent: 7.5 }], 3)).toBe(30.83);
  });
});

describe("custom option add-ons", () => {
  const options = [
    { type: "select", price: 0, values: [{ price: 0 }, { price: 40 }, { price: 75 }] },
    { type: "text", price: 25, values: [] },
    { type: "file", price: 100, values: [] },
  ];

  it("adds the chosen value's price and the price of filled-in options", () => {
    expect(addOnsFor(options, {})).toBe(0);
    expect(addOnsFor(options, { 0: "2" })).toBe(75);
    expect(addOnsFor(options, { 0: "1", 1: "Happy birthday" })).toBe(65);
    expect(addOnsFor(options, { 1: "", 2: [] })).toBe(0);
    expect(addOnsFor(options, { 2: ["/uploads/a.png"] })).toBe(100);
  });

  it("ignores a select answer that points at no value", () => {
    expect(addOnsFor(options, { 0: "9" })).toBe(0);
  });
});

describe("variants", () => {
  it("lists every combination of option values", () => {
    expect(optionCombinations([])).toEqual([{}]);
    expect(
      optionCombinations([
        { name: "Size", values: ["S", "M"] },
        { name: "Colour", values: ["Red", "Blue"] },
      ]),
    ).toEqual([
      { Size: "S", Colour: "Red" },
      { Size: "S", Colour: "Blue" },
      { Size: "M", Colour: "Red" },
      { Size: "M", Colour: "Blue" },
    ]);
  });

  it("builds the same key whatever the option order", () => {
    expect(variantKey({ Size: "M", Colour: "Blue" })).toBe(variantKey({ Colour: "Blue", Size: "M" }));
    expect(variantKey({ Size: "M", Colour: "Blue" })).toBe("Colour=Blue|Size=M");
    expect(describeVariant({ Size: "M", Colour: "Blue" })).toBe("Size: M · Colour: Blue");
  });
});

describe("formatInr", () => {
  it("formats rupees the Indian way", () => {
    expect(formatInr(1500)).toBe("₹1,500");
    expect(formatInr(125000)).toBe("₹1,25,000");
    expect(formatInr("474.05")).toBe("₹474.05");
    expect(formatInr({ toString: () => "99.5" })).toBe("₹99.50");
    expect(formatInr(null)).toBe("—");
  });
});
