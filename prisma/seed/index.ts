/**
 * Seed the database.
 *   npx prisma db seed              → roles + first Owner admin (empty store)
 *   npx prisma db seed -- --demo    → also the demo catalogue, coupons and testimonials
 *   npx prisma db seed -- --demo --fresh  → replace the catalogue, customers and orders with a new demo
 * Safe to run again: existing roles/admins are kept and the demo is skipped if products exist.
 */
import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../src/generated/prisma/client";
import { databaseConfig } from "../../src/lib/db-config";
import { hashPassword, randomPassword } from "../../src/lib/auth/tokens";
import { DEFAULT_ROLES, OWNER_ROLE } from "../../src/modules/team/permissions";
import { seedDemoSales } from "./demo-sales";
import { DEMO_ATTRIBUTES, DEMO_CATALOG, DEMO_COMBOS, DEMO_COUPONS, DEMO_TESTIMONIALS, demoPhotos, slugify, type DemoProduct } from "./demo-catalog";

const db = new PrismaClient({ adapter: new PrismaMariaDb(databaseConfig()) });
const withDemo = process.argv.includes("--demo");


async function seedTeam() {
  await db.role.upsert({ where: { name: OWNER_ROLE }, update: { isOwner: true }, create: { name: OWNER_ROLE, isOwner: true, permissions: [] } });
  for (const [name, permissions] of Object.entries(DEFAULT_ROLES)) {
    await db.role.upsert({ where: { name }, update: {}, create: { name, permissions } });
  }

  if ((await db.admin.count()) > 0) {
    console.log("• Admins already exist, keeping them.");
    return;
  }

  const owner = await db.role.findUniqueOrThrow({ where: { name: OWNER_ROLE } });
  const email = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || randomPassword();
  await db.admin.create({ data: { name: "Shop Owner", email, passwordHash: await hashPassword(password), roleId: owner.id } });

  console.log("\n  First Owner admin created");
  console.log(`  Email:    ${email}`);
  if (!process.env.ADMIN_PASSWORD) console.log(`  Password: ${password}`);
  console.log("  → Sign in at /admin and change the password in Profile.\n");
}

/** Every combination of option values, e.g. Size × Colour. */
function combinations(options: { name: string; values: string[] }[]): Record<string, string>[] {
  return options.reduce<Record<string, string>[]>(
    (acc, opt) => acc.flatMap((combo) => opt.values.map((v) => ({ ...combo, [opt.name]: v }))),
    [{}],
  );
}

async function seedDemo() {
  if ((await db.product.count()) > 0) {
    console.log("• Products already exist, skipping the demo catalogue.");
    return;
  }

  const attributes = new Map<string, { id: number; type: string; multiple: boolean; values: string[] }>();
  for (const [i, a] of DEMO_ATTRIBUTES.entries()) {
    const values: string[] = ("values" in a && a.values) || [];
    const row = await db.attribute.create({
      data: { name: a.name, type: a.type, multiple: "multiple" in a ? Boolean(a.multiple) : false, values, sortOrder: i },
    });
    attributes.set(a.name, { id: row.id, type: row.type, multiple: row.multiple, values });
  }

  const productIds = new Map<string, number>();
  const categoryIds = new Map<string, number>();

  for (const [ci, cat] of DEMO_CATALOG.entries()) {
    const category = await db.category.create({
      data: { name: cat.name, slug: slugify(cat.name), blurb: cat.blurb, image: demoPhotos(cat.products[0])[0], sortOrder: ci },
    });
    categoryIds.set(cat.name, category.id);

    for (const p of cat.products) {
      const id = await createProduct(category.id, p, attributes);
      productIds.set(p.name, id);
    }
  }

  for (const [i, [main, suggested, discount]] of DEMO_COMBOS.entries()) {
    await db.productCombo.create({
      data: { productId: productIds.get(main)!, comboProductId: productIds.get(suggested)!, discount, sortOrder: i },
    });
  }

  const today = new Date();
  const nextYear = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
  for (const c of DEMO_COUPONS) {
    await db.coupon.create({
      data: {
        code: c.code,
        description: c.description,
        type: c.type,
        value: c.value,
        maxDiscount: "maxDiscount" in c ? c.maxDiscount : null,
        minOrder: "minOrder" in c ? c.minOrder : null,
        firstOrderOnly: "firstOrderOnly" in c ? c.firstOrderOnly : false,
        perCustomer: "perCustomer" in c ? c.perCustomer : null,
        isPublic: "isPublic" in c ? c.isPublic : true,
        categoryIds: "category" in c && c.category ? [categoryIds.get(c.category)!] : undefined,
        expiresAt: nextYear,
      },
    });
  }

  for (const [i, t] of DEMO_TESTIMONIALS.entries()) {
    await db.testimonial.create({ data: { ...t, sortOrder: i, givenOn: today } });
  }

  console.log(
    `• Demo catalogue: ${DEMO_CATALOG.length} categories, ${productIds.size} products, ${DEMO_ATTRIBUTES.length} attributes, ` +
      `${DEMO_COMBOS.length} combos, ${DEMO_COUPONS.length} coupons, ${DEMO_TESTIMONIALS.length} testimonials.`,
  );
}

async function createProduct(
  categoryId: number,
  p: DemoProduct,
  attributes: Map<string, { id: number; type: string; multiple: boolean; values: string[] }>,
): Promise<number> {
  const slug = slugify(p.name);
  const options = (p.options ?? []).map(({ name, values }) => ({ name, values }));

  const customOptions = (p.custom ?? []).map((c) => {
    if ("attribute" in c) {
      const a = attributes.get(c.attribute)!;
      // Select attributes: the first value is free; the others cost `price` extra per unit.
      const values = a.type === "select" ? a.values.map((label, i) => ({ label, price: i === 0 ? 0 : (c.price ?? 0) })) : [];
      return {
        source: "attribute", attributeId: a.id, label: c.attribute, type: a.type, required: Boolean(c.required),
        multiple: a.multiple, price: a.type === "select" ? 0 : (c.price ?? 0), values,
      };
    }
    return { source: "custom", attributeId: null, label: c.label, type: c.type, required: Boolean(c.required), multiple: Boolean(c.multiple), price: 0, values: [] };
  });

  const combos = combinations(p.options ?? []);
  const variants = combos.map((combo, i) => {
    const extra = (p.options ?? []).reduce((sum, opt) => sum + (opt.add?.[combo[opt.name]] ?? 0), 0);
    const price = p.quote ? null : p.price + extra;
    const code = Object.values(combo).map((v) => v.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase());
    return {
      sku: [slug.toUpperCase().slice(0, 12), ...code].join("-").slice(0, 64),
      options: combo,
      price,
      mrp: price && p.mrp ? Math.round(price * p.mrp) : null,
      stockQty: p.stock === undefined ? null : p.stock,
      weightGrams: p.weight ?? null,
      sortOrder: i,
    };
  });

  const prices = variants.map((v) => v.price).filter((v): v is number => v !== null);

  const product = await db.product.create({
    data: {
      categoryId,
      slug,
      name: p.name,
      description: p.description,
      image: demoPhotos(p)[0],
      gallery: demoPhotos(p).slice(1),
      options,
      customOptions,
      quantityDiscounts: p.discounts ?? [],
      isQuote: Boolean(p.quote),
      isFeatured: Boolean(p.featured),
      allowsDesign: Boolean(p.design),
      requiresShipping: p.shipping ?? true,
      hsnCode: p.hsn ?? null,
      gstRate: p.gst ?? null,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      variants: { create: variants },
    },
  });
  return product.id;
}

/** --fresh: remove the catalogue, customers and sales so the demo can be seeded again. Team, roles and settings stay. */
async function clearStore() {
  await db.orderStatusHistory.deleteMany();
  await db.orderProof.deleteMany();
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.quoteRequest.deleteMany();
  await db.cart.deleteMany();
  await db.address.deleteMany();
  await db.session.deleteMany({ where: { customerId: { not: null } } });
  await db.customer.deleteMany();
  await db.productCombo.deleteMany();
  await db.productVariant.deleteMany();
  await db.product.deleteMany();
  await db.category.deleteMany();
  await db.attribute.deleteMany();
  await db.coupon.deleteMany();
  await db.testimonial.deleteMany();
  console.log("• Cleared the catalogue, customers and orders (--fresh).");
}

async function main() {
  await seedTeam();
  if (process.argv.includes("--fresh")) await clearStore();
  if (withDemo) {
    await seedDemo();
    await seedDemoSales(db);
  }
  else console.log("• Empty store (run with -- --demo for the demo catalogue).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
