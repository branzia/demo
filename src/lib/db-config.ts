import { PrismaPg } from "@prisma/adapter-pg";

/** Builds the PostgreSQL driver config from DATABASE_URL (postgresql://user:pass@host:port/db?schema=public). */
export function databaseConfig(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  const schema = new URL(url).searchParams.get("schema") ?? undefined;
  return {
    pool: { connectionString: url, max: 10 },
    // `?schema=` is a Prisma URL option, not a pg one, so it goes to the adapter separately
    options: schema ? { schema } : undefined,
  };
}

/** The Prisma driver adapter for DATABASE_URL. Shared by the app, the worker and the seed. */
export function databaseAdapter(url = process.env.DATABASE_URL) {
  const { pool, options } = databaseConfig(url);
  return new PrismaPg(pool, options);
}
