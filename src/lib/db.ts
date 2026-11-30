import "server-only";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseAdapter } from "./db-config";

function createClient() {
  return new PrismaClient({ adapter: databaseAdapter() });
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient>; prismaUrl?: string };

// One Prisma client per process, re-used across hot reloads in development.
// A new client is made when DATABASE_URL changes (e.g. after editing .env).
if (!globalForPrisma.prisma || globalForPrisma.prismaUrl !== process.env.DATABASE_URL) {
  void globalForPrisma.prisma?.$disconnect();
  globalForPrisma.prisma = createClient();
  globalForPrisma.prismaUrl = process.env.DATABASE_URL;
}

export const db = globalForPrisma.prisma;
