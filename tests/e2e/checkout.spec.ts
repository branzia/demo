import { expect, test, type Page } from "@playwright/test";
import { E2E_NAME, e2ePhone } from "./shopper";

/**
 * The storefront checkout from product page to the order confirmation, as a guest.
 * Uses the demo catalogue: "Body & Face Lotion" (₹349, no options) and the FLAT100 coupon
 * (₹100 off orders of ₹999 or more). Default demo payment settings: COD on for local and
 * courier delivery (₹40 fee, ₹200 – ₹15,000), pay at shop on for pickup.
 */
const PRODUCT = "/p/body-and-face-lotion";

async function addToCart(page: Page, qty: number) {
  await page.goto(PRODUCT);
  await expect(page.getByRole("heading", { level: 1, name: "Body & Face Lotion" })).toBeVisible();
  await page.locator('input[name="qty"]').fill(String(qty));
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("status").filter({ hasText: "to your cart" })).toContainText("Body & Face Lotion");
}

async function fillDetails(page: Page, phone: string) {
  await page.getByLabel("Full name *").fill(E2E_NAME);
  await page.getByLabel("WhatsApp number *").fill(phone);
  await page.getByLabel("WhatsApp number *").blur();
}

test.beforeEach(async ({ context }) => {
  // every test starts with an empty cart
  await context.clearCookies();
});

test("guest orders for store pickup and pays at the shop", async ({ page }, info) => {
  await addToCart(page, 1);

  await page.goto("/cart");
  await expect(page.getByText("Body & Face Lotion").first()).toBeVisible();
  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await expect(page).toHaveURL(/\/checkout$/);

  await fillDetails(page, e2ePhone(info.project.name, 1));
  await page.getByRole("radio", { name: /Store pickup/ }).check();
  await page.getByRole("radio", { name: /^Pay at the shop/ }).check();

  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/order\/[^/]+\/thanks/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Thank you! Order");
});

test("guest orders by courier with a coupon and Cash on Delivery", async ({ page }, info) => {
  await addToCart(page, 3); // 3 × ₹349 = ₹1,047, enough for FLAT100

  await page.goto("/checkout");
  await fillDetails(page, e2ePhone(info.project.name, 2));

  await page.getByRole("radio", { name: /Courier/ }).check();
  await page.getByLabel(/Delivery address/i).fill("12 Test Street, Anna Nagar");
  await page.getByLabel(/Pincode/i).fill("600040");
  await page.getByLabel(/City/i).fill("Chennai");

  // a wrong code is refused, the real one applies ₹100 off
  const couponBox = page.getByRole("textbox", { name: "Coupon code" });
  await couponBox.fill("NOTACODE");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("This coupon code is not valid.")).toBeVisible();

  await couponBox.fill("flat100");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(/FLAT100/).first()).toBeVisible();
  await expect(page.getByText("−₹100")).toBeVisible();

  // COD adds its handling fee to the total
  await page.getByRole("radio", { name: /Cash on Delivery/ }).check();
  await expect(page.getByText("COD handling", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/order\/[^/]+\/thanks/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Thank you! Order");
  await expect(page.getByRole("heading", { name: /Payment · Cash on Delivery/ })).toBeVisible();
});

test("checkout asks for the missing details instead of placing the order", async ({ page }) => {
  await addToCart(page, 1);
  await page.goto("/checkout");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
});

test("an empty cart can't be checked out", async ({ page }) => {
  await page.goto("/checkout");
  await expect(page).toHaveURL(/\/cart$/);
});
