import type { Prisma, PrismaClient } from "@prisma/client";

import { createPrismaClient } from "./prisma";

type SeedDb = PrismaClient | Prisma.TransactionClient;

export async function seedDefaults(db: SeedDb) {
  await db.user.upsert({
    where: { id: "user-analyst-1" },
    update: {
      email: "analyst@example.com",
      displayName: "Default Analyst",
      role: "analyst"
    },
    create: {
      id: "user-analyst-1",
      email: "analyst@example.com",
      displayName: "Default Analyst",
      role: "analyst"
    }
  });

  await db.policy.upsert({
    where: { id: "policy-v1" },
    update: {
      version: "policy.v1",
      name: "Internal MVP Policy",
      config: JSON.stringify({
        supportedJurisdictions: ["GB", "US", "EU", "AE"],
        lowRiskRequiresCompleteCoverage: true
      })
    },
    create: {
      id: "policy-v1",
      version: "policy.v1",
      name: "Internal MVP Policy",
      config: JSON.stringify({
        supportedJurisdictions: ["GB", "US", "EU", "AE"],
        lowRiskRequiresCompleteCoverage: true
      })
    }
  });
}

async function main() {
  const prisma = createPrismaClient();

  try {
    await seedDefaults(prisma);
    console.log("Seeded default analyst user and policy.");
  } finally {
    await prisma.$disconnect();
  }
}

void (import.meta.url === `file://${process.argv[1]}` ? main() : Promise.resolve());
