import { randomUUID } from "node:crypto";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";

import { applyPrismaSchema } from "./prisma-apply";
import { seedDefaults } from "./seed";
import { createPrismaClient } from "./prisma";

const execFile = promisify(execFileCallback);

export async function createTestPrisma() {
  const databaseName = `aml_dd_test_${randomUUID().replaceAll("-", "")}`;
  const databaseUrl = `postgresql://${encodeURIComponent(process.env.USER ?? "postgres")}@localhost:5432/${databaseName}?schema=public`;

  await applyPrismaSchema(databaseUrl, { reset: true });

  const prisma = createPrismaClient(databaseUrl);
  await seedDefaults(prisma);

  return {
    prisma,
    async cleanup() {
      await prisma.$disconnect();
      await execFile("dropdb", ["--if-exists", databaseName]);
    }
  };
}
