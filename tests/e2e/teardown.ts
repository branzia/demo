import "dotenv/config";
import pg from "pg";
import { E2E_NAME, E2E_PHONE_PREFIX } from "./shopper";

/**
 * Deletes the orders and guest customer accounts the checkout tests created
 * (their items, payments and timeline go with them). Set E2E_KEEP_ORDERS=1 to keep them.
 */
export default async function teardown() {
  const url = process.env.DATABASE_URL;
  if (process.env.E2E_KEEP_ORDERS === "1" || !url) return;

  const u = new URL(url);
  const schema = u.searchParams.get("schema") || "public";
  u.searchParams.delete("schema");

  const client = new pg.Client({ connectionString: u.toString() });
  await client.connect();
  try {
    await client.query(`SET search_path TO "${schema.replace(/"/g, "")}"`);
    const like = `${E2E_PHONE_PREFIX}%`;
    const orders = await client.query(`DELETE FROM orders WHERE phone LIKE $1 AND "customerName" = $2`, [like, E2E_NAME]);
    const customers = await client.query(`DELETE FROM customers WHERE phone LIKE $1 AND name = $2`, [like, E2E_NAME]);
    console.log(`e2e teardown: removed ${orders.rowCount} test orders and ${customers.rowCount} test customers`);
  } finally {
    await client.end();
  }
}
