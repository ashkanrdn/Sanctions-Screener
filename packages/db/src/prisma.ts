import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

declare global {
  var __amlDdPrisma__: PrismaClient | undefined;
}

const defaultConnectionString =
  process.env.DATABASE_URL ?? buildDefaultPostgresUrl();

export function createPrismaClient(
  connectionString = defaultConnectionString
): PrismaClient {
  const adapter = new PrismaPg({ connectionString });

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
  });
}

export const prisma = globalThis.__amlDdPrisma__ ?? createPrismaClient();

if (process.env.NODE_ENV !== "production" && !globalThis.__amlDdPrisma__) {
  globalThis.__amlDdPrisma__ = prisma;
}

function buildDefaultPostgresUrl(): string {
  const user = encodeURIComponent(process.env.USER ?? "postgres");
  return `postgresql://${user}@localhost:5432/aml_dd?schema=public`;
}
