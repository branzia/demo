import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseConfig } from "./db-config";

function createClient() {
  return new PrismaClient({ adapter: new PrismaMariaDb(databaseConfig()) });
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
