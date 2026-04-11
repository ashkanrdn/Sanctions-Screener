import "dotenv/config";

import { applyPrismaSchema } from "./prisma-apply";

const databaseUrl =
  process.env.DATABASE_URL ??
  `postgresql://${encodeURIComponent(process.env.USER ?? "postgres")}@localhost:5432/aml_dd?schema=public`;

async function main() {
  await applyPrismaSchema(databaseUrl, { reset: false });
  console.log(`Applied Prisma schema to ${databaseUrl}`);
}

void main();
