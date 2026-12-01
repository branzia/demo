/**
 * Runs the database seed as part of `npm run build` when SEED_ON_BUILD is set,
 * so a hosted database (e.g. Vercel + Prisma Postgres) can be seeded without
 * copying its password to a local machine.
 *   SEED_ON_BUILD=demo   → roles, first admin and the demo catalogue
 *   SEED_ON_BUILD=empty  → roles and first admin only
 * The seed is safe to re-run: existing admins are kept and the demo is skipped once products exist.
 */
import { execSync } from "node:child_process";

const mode = process.env.SEED_ON_BUILD?.trim().toLowerCase();
if (!mode) process.exit(0);
if (mode !== "demo" && mode !== "empty") {
  console.error(`SEED_ON_BUILD must be "demo" or "empty", got "${mode}".`);
  process.exit(1);
}
console.log(`SEED_ON_BUILD=${mode}: seeding the database…`);
execSync(mode === "demo" ? "npx prisma db seed -- --demo" : "npx prisma db seed", { stdio: "inherit" });
