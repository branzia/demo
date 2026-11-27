/**
 * Demo customers, orders and quote requests, so the dashboard, order lists and
 * reports have something to show. All names, phones and addresses are made up.
 */
import type { PrismaClient } from "../../src/generated/prisma/client";
import type { DeliveryMethod, OrderStatus, PaymentMethod, QuoteStatus } from "../../src/generated/prisma/enums";
import { hashPassword } from "../../src/lib/auth/tokens";

/** The first demo customer can sign in to the storefront account (local demo only). */
export const DEMO_CUSTOMER = { email: "priya1@example.com", password: "demo12345" };

const CUSTOMERS = [
  ["Priya Sharma", "Chennai", "600028"],
  ["Rahul Kumar", "Coimbatore", "641002"],
  ["Anitha Raj", "Madurai", "625001"],
  ["Mohammed Faizal", "Tiruchirappalli", "620001"],
  ["Divya Menon", "Salem", "636007"],
  ["Karthik Subramani", "Erode", "638001"],
  ["Lakshmi Narayanan", "Thanjavur", "613001"],
  ["Arjun Prakash", "Vellore", "632001"],
  ["Meena Krishnan", "Tirunelveli", "627001"],
  ["Suresh Babu", "Puducherry", "605001"],
] as const;

/** status, payment method, payment status, delivery, days ago — a realistic spread for a month of trading */
const ORDERS: [OrderStatus, PaymentMethod, "pending" | "paid", DeliveryMethod, number][] = [
  ["placed", "cod", "pending", "local", 0],
  ["placed", "upi", "pending", "courier", 1],
  ["placed", "razorpay", "paid", "courier", 1],
  ["proof_sent", "upi", "pending", "pickup", 2],
  ["proof_sent", "bank", "pending", "courier", 3],
  ["proof_approved", "razorpay", "paid", "local", 3],
  ["confirmed", "cod", "pending", "local", 4],
  ["confirmed", "razorpay", "paid", "courier", 4],
  ["processing", "razorpay", "paid", "courier", 5],
  ["processing", "cod", "pending", "local", 5],
  ["processing", "upi", "paid", "pickup", 6],
  ["ready", "shop", "pending", "pickup", 6],
  ["ready", "upi", "paid", "pickup", 7],
  ["shipped", "razorpay", "paid", "courier", 7],
  ["shipped", "cod", "pending", "courier", 8],
  ["shipped", "cod", "pending", "local", 9],
  ["delivered", "razorpay", "paid", "courier", 9],
  ["delivered", "cod", "paid", "local", 10],
  ["delivered", "upi", "paid", "pickup", 11],
  ["delivered", "razorpay", "paid", "courier", 12],
  ["delivered", "cod", "paid", "local", 13],
  ["delivered", "bank", "paid", "courier", 14],
  ["delivered", "razorpay", "paid", "courier", 16],
  ["delivered", "shop", "paid", "pickup", 18],
  ["delivered", "razorpay", "paid", "courier", 20],
  ["delivered", "cod", "paid", "local", 22],
  ["delivered", "upi", "paid", "courier", 25],
  ["delivered", "razorpay", "paid", "courier", 28],
  ["cancelled", "razorpay", "pending", "courier", 8],
  ["cancelled", "cod", "pending", "local", 15],
];

const QUOTES: [QuoteStatus, string, string, number][] = [
  ["new", "Men's Check Shirt", "120 shirts for our staff", 0],
  ["new", "Wireless Earphones", "50 pieces for corporate gifting", 1],
  ["contacted", "Insulated Lunch Box", "200 boxes for a school", 3],
  ["contacted", "Structured Handbag", "40 bags, wholesale", 5],
  ["quoted", "Faux Leather Backpack", "75 backpacks", 6],
  ["quoted", "Premium Basmati Rice", "100 kg for a restaurant", 9],
  ["won", "Training Football", "60 balls for a sports academy", 12],
  ["lost", "Smartphone 6.6\" 128 GB", "25 phones for a sales team", 15],
];

const DELIVERY_FEE: Record<DeliveryMethod, number> = { pickup: 0, local: 50, courier: 80 };

export async function seedDemoSales(db: PrismaClient) {
  if ((await db.order.count()) > 0) {
    console.log("• Orders already exist, skipping demo orders.");
    return;
  }

  const customers = [];
  for (const [i, [name, city, pincode]] of CUSTOMERS.entries()) {
    const email = `${name.split(" ")[0].toLowerCase()}${i + 1}@example.com`;
    const phone = `9${String(800000000 + i * 1234567).padStart(9, "0")}`;
    const created = new Date(Date.now() - (40 - i * 3) * 86_400_000);
    customers.push(
      await db.customer.create({
        data: {
          name, email, phone, createdAt: created,
          ...(i === 0 && { passwordHash: await hashPassword(DEMO_CUSTOMER.password) }),
          addresses: { create: { label: "Home", name, phone, line: `${10 + i}, Demo Street, ${city}`, city, state: "Tamil Nadu", pincode, isDefault: true } },
        },
      }),
    );
  }

  const products = await db.product.findMany({ where: { isQuote: false }, include: { variants: { take: 1, orderBy: { sortOrder: "asc" } } } });
  if (!products.length) return;

  for (const [i, [status, paymentMethod, paymentStatus, deliveryMethod, daysAgo]] of ORDERS.entries()) {
    const customer = customers[i % customers.length];
    const createdAt = new Date(Date.now() - daysAgo * 86_400_000 - (i % 7) * 3_600_000);
    const lines = [products[(i * 7) % products.length], ...(i % 3 === 0 ? [products[(i * 11 + 3) % products.length]] : [])];

    const items = lines.map((p, n) => {
      const v = p.variants[0];
      const quantity = 1 + ((i + n) % 4);
      const unit = Number(v?.price ?? p.minPrice ?? 0);
      return {
        productId: p.id, variantId: v?.id ?? null, name: p.name, sku: v?.sku ?? null,
        summary: v && Object.keys(v.options as object).length ? Object.entries(v.options as Record<string, string>).map(([k, val]) => `${k}: ${val}`).join(" · ") : null,
        quantity, unitPrice: unit, price: unit * quantity, gstRate: p.gstRate, hsnCode: p.hsnCode, config: { variantId: v?.id ?? null },
      };
    });
    const subtotal = items.reduce((s, it) => s + it.price, 0);
    const deliveryFee = DELIVERY_FEE[deliveryMethod];
    const codFee = paymentMethod === "cod" ? 40 : 0;
    const address = await db.address.findFirst({ where: { customerId: customer.id } });

    await db.order.create({
      data: {
        number: `ORD${createdAt.toISOString().slice(2, 10).replace(/-/g, "")}${String(i + 1).padStart(3, "0")}`,
        customerId: customer.id, customerName: customer.name, phone: customer.phone!, email: customer.email,
        status, subtotal, deliveryMethod, deliveryFee, codFee, total: subtotal + deliveryFee + codFee,
        address: deliveryMethod === "pickup" || !address ? undefined : { name: customer.name, phone: customer.phone, line: address.line, city: address.city, state: address.state, pincode: address.pincode },
        paymentMethod, paymentStatus, paidAt: paymentStatus === "paid" ? createdAt : null,
        createdAt, updatedAt: createdAt,
        items: { create: items },
        history: { create: [{ status: "placed", note: "Order placed on the website", by: "Customer", createdAt }, ...(status !== "placed" ? [{ status, by: "Shop Owner", createdAt: new Date(createdAt.getTime() + 3_600_000) }] : [])] },
        ...(status === "proof_sent" && i % 2 === 1
          ? { proofs: { create: { filePath: "/uploads/demo-proof.png", status: "changes_requested", customerComment: "Please make the name bigger.", respondedAt: new Date() } } }
          : {}),
      },
    });
  }

  for (const [i, [status, productName, quantity, daysAgo]] of QUOTES.entries()) {
    const c = customers[(i + 3) % customers.length];
    const product = await db.product.findFirst({ where: { name: productName } });
    await db.quoteRequest.create({
      data: {
        name: c.name, phone: c.phone, email: c.email, productId: product?.id, categoryId: product?.categoryId, quantity, status,
        details: `Looking for ${quantity}. Please share the best price and delivery time.`,
        source: i % 3 === 0 ? "instagram" : "web",
        quotedAmount: status === "quoted" || status === "won" ? 4500 + i * 750 : null,
        createdAt: new Date(Date.now() - daysAgo * 86_400_000),
      },
    });
  }

  console.log(`• Demo sales: ${CUSTOMERS.length} customers, ${ORDERS.length} orders, ${QUOTES.length} quote requests.`);
  console.log(`• Demo customer login: ${DEMO_CUSTOMER.email} / ${DEMO_CUSTOMER.password}`);
}
