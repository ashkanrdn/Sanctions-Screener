import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { applyPrismaSchema } from "./prisma-apply";

const here = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(here, "../../../.env") });

const databaseUrl =
  process.env.DATABASE_URL ??
  `postgresql://${encodeURIComponent(process.env.USER ?? "postgres")}@localhost:5432/aml_dd?schema=public`;

async function main() {
  await applyPrismaSchema(databaseUrl, { reset: false });
  console.log(`Applied Prisma schema to ${databaseUrl}`);
}

void main();
