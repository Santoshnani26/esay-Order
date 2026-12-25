import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

if (process.env.DATABASE_URL?.startsWith("file:/tmp/")) {
  const databasePath = "/tmp/dev.db";
  if (!fs.existsSync(databasePath)) {
    const bundledDatabase = path.join(process.cwd(), "prisma", "dev.db");
    if (fs.existsSync(bundledDatabase)) {
      fs.copyFileSync(bundledDatabase, databasePath);
    }
  }
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
