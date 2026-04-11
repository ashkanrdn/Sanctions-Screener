import type { Prisma, PrismaClient } from "@prisma/client";

import { SANCTIONS_SOURCES } from "@aml-dd/connectors";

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
      config: {
        supportedJurisdictions: ["GB", "US", "EU", "AE"],
        lowRiskRequiresCompleteCoverage: true
      }
    },
    create: {
      id: "policy-v1",
      version: "policy.v1",
      name: "Internal MVP Policy",
      config: {
        supportedJurisdictions: ["GB", "US", "EU", "AE"],
        lowRiskRequiresCompleteCoverage: true
      }
    }
  });

  // Seed SourceDefinition rows for all known sanctions sources.
  // Active (OFAC) sources are seeded identically to expansion sources;
  // "active" is a runtime config concept, not a DB flag.
  for (const source of SANCTIONS_SOURCES) {
    await db.sourceDefinition.upsert({
      where: { id: source.id },
      update: {
        name: source.name,
        sourceType: "sanctions_list",
        jurisdiction: source.jurisdiction === "MULTI" ? null : source.jurisdiction,
        officialUrl: source.officialUrl,
        updateCadence: source.updateCadence
      },
      create: {
        id: source.id,
        name: source.name,
        sourceType: "sanctions_list",
        jurisdiction: source.jurisdiction === "MULTI" ? null : source.jurisdiction,
        officialUrl: source.officialUrl,
        updateCadence: source.updateCadence
      }
    });
  }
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
