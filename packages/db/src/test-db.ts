import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { applyPrismaSchema } from "./prisma-apply";
import { seedDefaults } from "./seed";
import { createPrismaClient } from "./prisma";

export async function createTestPrisma() {
  const tempDir = await mkdtemp(path.join(tmpdir(), "aml-dd-prisma-"));
  const databaseUrl = `file:${path.join(tempDir, "test.db")}`;

  await applyPrismaSchema(databaseUrl, { reset: true });

  const prisma = createPrismaClient(databaseUrl);
  await seedDefaults(prisma);

  return {
    prisma,
    async cleanup() {
      await prisma.$disconnect();
      await rm(tempDir, { recursive: true, force: true });
    }
  };
}
