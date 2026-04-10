import path from "node:path";
import { fileURLToPath } from "node:url";

import { applyPrismaSchema } from "./prisma-apply";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const databaseUrl =
  process.env.DATABASE_URL ?? `file:${path.join(packageRoot, "prisma", "dev.db")}`;

async function main() {
  await applyPrismaSchema(databaseUrl, { reset: true });
  console.log(`Applied Prisma schema to ${databaseUrl}`);
}

void main();
