import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      env().NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (env().NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  logger.info("database_connected");
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
