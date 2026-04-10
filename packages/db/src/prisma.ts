import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@prisma/client";
import { existsSync } from "node:fs";
import path from "node:path";

declare global {
  var __amlDdPrisma__: PrismaClient | undefined;
}

const defaultConnectionString =
  process.env.DATABASE_URL ?? `file:${resolveWorkspaceDatabasePath()}`;

export function createPrismaClient(
  connectionString = defaultConnectionString
): PrismaClient {
  const adapter = new PrismaBetterSqlite3({ url: connectionString });

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
  });
}

export const prisma = globalThis.__amlDdPrisma__ ?? createPrismaClient();

if (process.env.NODE_ENV !== "production" && !globalThis.__amlDdPrisma__) {
  globalThis.__amlDdPrisma__ = prisma;
}

function resolveWorkspaceDatabasePath(): string {
  const candidates = [
    path.resolve(process.cwd(), "packages", "db", "prisma", "dev.db"),
    path.resolve(process.cwd(), "..", "packages", "db", "prisma", "dev.db"),
    path.resolve(process.cwd(), "..", "..", "packages", "db", "prisma", "dev.db")
  ];

  const existing = candidates.find((candidate) =>
    existsSync(path.dirname(candidate))
  );

  return existing ?? candidates[0]!;
}
