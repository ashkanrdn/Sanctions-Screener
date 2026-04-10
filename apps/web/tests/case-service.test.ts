import { describe, expect, it } from "vitest";

import { createTestPrisma } from "@aml-dd/db";

import {
  createCaseFromInput,
  getCaseReviewData,
  startCase
} from "../src/server/cases/service";

describe("case service", () => {
  it("creates a case and derives review data", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "AI Solutions",
          jurisdiction: "GB",
          mode: "quick_screen"
        },
        testDb.prisma
      );

      expect(created.caseRecord.status).toBe("draft");

      const review = await getCaseReviewData(created.caseRecord.id, testDb.prisma);
      expect(review?.screeningProfile.policyVersion).toBe("policy.v1");
      expect(review?.groupedResults[0]?.title).toBe("Match candidates");
    } finally {
      await testDb.cleanup();
    }
  });

  it("queues a case for workflow", async () => {
    const testDb = await createTestPrisma();

    try {
      const created = await createCaseFromInput(
        {
          name: "Prime AI Solutions",
          jurisdiction: "GB",
          mode: "quick_screen"
        },
        testDb.prisma
      );

      const queued = await startCase(created.caseRecord.id, testDb.prisma);
      expect(queued.status).toBe("queued");
    } finally {
      await testDb.cleanup();
    }
  });
});
