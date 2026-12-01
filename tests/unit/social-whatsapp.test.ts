import { describe, expect, it } from "vitest";
import { firstMatch, normalize, splitKeywords } from "@/modules/social/keywords";
import { commentBlockers, dmBlockers } from "@/modules/social/automation-input";
import { formatPhone, fromWhatsAppId, normalizePhone } from "@/modules/whatsapp/phone";
import { buildComponents, missing, preview, slots } from "@/modules/whatsapp/render";

describe("automation keyword matching", () => {
  it("normalises case, punctuation and stretched letters", () => {
    expect(normalize("PRICEEEE???  pls!!")).toBe("pricee pls");
  });

  it("matches whole words and phrases, not parts of words", () => {
    expect(firstMatch("What is the price?", ["rate", "price"])).toBe("price");
    expect(firstMatch("priceeee pls", ["price"])).toBe("price");
    expect(firstMatch("How much for 2?", ["how much"])).toBe("how much");
    expect(firstMatch("surprise!", ["rise"])).toBeNull();
    expect(firstMatch("", ["price"])).toBeNull();
    expect(firstMatch("price", "not-a-list")).toBeNull();
  });

  it("matches transliterated and Indic-script keywords", () => {
    expect(firstMatch("evlo bro?", ["evlo"])).toBe("evlo");
    expect(firstMatch("இதன் விலை என்ன", ["விலை"])).toBe("விலை");
    expect(firstMatch("यह कितना है", ["कितना"])).toBe("कितना");
  });

  it("splits a keyword box into unique keywords", () => {
    expect(splitKeywords("price, rate\nrate\n ,evlo")).toEqual(["price", "rate", "evlo"]);
  });
});

describe("automation builder checks", () => {
  const rule = { name: "Price", enabled: true, keywords: ["price"], publicReplyEnabled: true, publicReplies: ["Sent you a DM!"], dmEnabled: true, dmMessage: "Here it is", productId: null };

  it("accepts a complete rule", () => {
    expect(commentBlockers([rule as never], null)).toEqual([]);
  });

  it("lists what is missing", () => {
    expect(commentBlockers([{ ...rule, keywords: [], publicReplies: [" "] } as never], null)).toEqual(["Price: add at least one keyword.", "Price: write the public reply."]);
    expect(commentBlockers([{ ...rule, enabled: false } as never], null)).toEqual(["Add at least one enabled rule."]);
    expect(dmBlockers({ triggerMode: "any", keywords: [], message: "Hi", productId: null } as never, true)).toEqual(['An "Any message" reply already exists. Edit that one instead.']);
  });
});

describe("WhatsApp phone numbers", () => {
  it("turns Indian mobile numbers into +91 format", () => {
    expect(normalizePhone("98765 43210")).toBe("+919876543210");
    expect(normalizePhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizePhone("09876543210")).toBe("+919876543210");
    expect(normalizePhone("0091 9876543210")).toBe("+919876543210");
    expect(normalizePhone("5876543210")).toBeNull(); // not a mobile number
    expect(normalizePhone("12345")).toBeNull();
    expect(fromWhatsAppId("919876543210")).toBe("+919876543210");
    expect(fromWhatsAppId("14155550100")).toBeNull();
    expect(formatPhone("+919876543210")).toBe("+91 98765 43210");
  });
});

describe("WhatsApp template rendering", () => {
  const template = {
    parameterFormat: "POSITIONAL",
    components: [
      { type: "HEADER", format: "IMAGE" },
      { type: "BODY", text: "Hi {{1}}, use {{2}} for 10% off.", example: { body_text: [["Priya", "DIWALI10"]] } },
      { type: "FOOTER", text: "Reply STOP to opt out" },
      { type: "BUTTONS", buttons: [{ type: "COPY_CODE", text: "Copy code", example: ["DIWALI10"] }] },
    ],
  };
  const vars = {
    "body.1": { source: "field" as const, value: "first_name", fallback: "there" },
    "body.2": { value: "DIWALI10" },
    "button.0": { value: "DIWALI10" },
  };
  const contact = { name: "Priya Raman", phoneE164: "+919876543210", customFields: {} };

  it("lists the slots to fill", () => {
    expect(slots(template).map((s) => s.key)).toEqual(["header.media", "body.1", "body.2", "button.0"]);
    expect(missing(template, vars, null)).toEqual(["Header image"]);
    expect(missing(template, vars, "/uploads/banner.jpg")).toEqual([]);
  });

  it("previews with field names before a contact is chosen, and real values after", () => {
    expect(preview(template, vars).body).toBe("Hi [First name], use DIWALI10 for 10% off.");
    expect(preview(template, vars, contact)).toMatchObject({ body: "Hi Priya, use DIWALI10 for 10% off.", media: "image", footer: "Reply STOP to opt out", buttons: ["Copy code"] });
    expect(preview(template, vars, { ...contact, name: null }).body).toBe("Hi there, use DIWALI10 for 10% off.");
  });

  it("builds the Cloud API components", () => {
    expect(buildComponents(template, vars, contact, "https://shop.test/banner.jpg")).toEqual([
      { type: "header", parameters: [{ type: "image", image: { link: "https://shop.test/banner.jpg" } }] },
      { type: "body", parameters: [{ type: "text", text: "Priya" }, { type: "text", text: "DIWALI10" }] },
      { type: "button", sub_type: "copy_code", index: "0", parameters: [{ type: "coupon_code", coupon_code: "DIWALI10" }] },
    ]);
  });
});
