import { describe, expect, it } from "vitest";

import { getSourceProfile } from "@aml-dd/connectors";
import type { CaseSubject } from "@aml-dd/contracts";
import { createTestPrisma } from "../../db/src";

import {
  assessSanctionsCandidate,
  buildIdentityVariants,
  loadOpenSanctionsSnapshot,
  retrieveSanctionsCandidates,
  type RetrievedSanctionsCandidate
} from "../src";

describe("OFAC snapshot parsing", () => {
  it("parses an SDN person fixture from the local snapshot", async () => {
    const source = getSourceProfile("ofac-sdn");
    if (!source) {
      throw new Error("Expected OFAC SDN source profile.");
    }

    const snapshot = await loadOpenSanctionsSnapshot(source);
    const entity = snapshot.entities.find(
      (candidate) => candidate.primaryName === "Michael Kuajien"
    );

    expect(snapshot.version).toBe("20260411021028-ndr");
    expect(entity).toMatchObject({
      entityType: "person",
      primaryName: "Michael Kuajien"
    });
    expect(entity?.birthDates).toContain("1979-01-01");
  });

  it("parses a CONS organization fixture from the local snapshot", async () => {
    const source = getSourceProfile("ofac-cons");
    if (!source) {
      throw new Error("Expected OFAC CONS source profile.");
    }

    const snapshot = await loadOpenSanctionsSnapshot(source);
    const entity = snapshot.entities.find((candidate) =>
      candidate.primaryName.includes("China Satellite Communications")
    );

    expect(snapshot.version).toBe("20260411023739-bgn");
    expect(entity).toMatchObject({
      entityType: "organization"
    });
    expect(entity?.programIds).toContain("US-NS-CMIC");
  });
});

describe("OFAC candidate assessment", () => {
  it("marks an exact person hit with corroborating DOB as confirmed", () => {
    const subject: CaseSubject = {
      id: "subject-1",
      caseId: "case-1",
      role: "primary_subject",
      entityType: "person",
      displayName: "Michael Kuajien",
      aliases: [],
      jurisdiction: "KE",
      dateOfBirth: "1979-01-01"
    };

    const candidate = buildCandidate({
      sourceEntityId: "entity-1",
      sourceListId: "ofac-sdn",
      entityType: "person",
      primaryName: "Michael Kuajien",
      birthDates: ["1979-01-01"],
      countries: ["ke"],
      score: 1
    });

    expect(
      assessSanctionsCandidate({
        subject,
        candidate
      })
    ).toMatchObject({
      matchState: "confirmed_hit",
      reasoningLevel: "strong_biographical_corroboration",
      recommendedAction: "accept_hit"
    });
  });

  it("marks an exact organization name with only jurisdiction support as possible", () => {
    const subject: CaseSubject = {
      id: "subject-2",
      caseId: "case-1",
      role: "primary_subject",
      entityType: "organization",
      displayName: "China Satellite Communications Co., Ltd.",
      aliases: [],
      jurisdiction: "CN"
    };

    const candidate = buildCandidate({
      sourceEntityId: "entity-2",
      sourceListId: "ofac-cons",
      entityType: "organization",
      primaryName: "China Satellite Communications Co., Ltd.",
      countries: ["cn"],
      score: 0.97
    });

    expect(
      assessSanctionsCandidate({
        subject,
        candidate
      })
    ).toMatchObject({
      matchState: "possible_hit",
      recommendedAction: "analyst_review"
    });
  });

  it("marks an exact person name without DOB as inconclusive", () => {
    const subject: CaseSubject = {
      id: "subject-3",
      caseId: "case-1",
      role: "primary_subject",
      entityType: "person",
      displayName: "Michael Kuajien",
      aliases: []
    };

    const candidate = buildCandidate({
      sourceEntityId: "entity-3",
      sourceListId: "ofac-sdn",
      entityType: "person",
      primaryName: "Michael Kuajien",
      birthDates: ["1979-01-01"],
      score: 1
    });

    expect(
      assessSanctionsCandidate({
        subject,
        candidate
      })
    ).toMatchObject({
      matchState: "inconclusive",
      reasoningLevel: "insufficient_data",
      recommendedAction: "gather_more_identifiers"
    });
  });

  it("dismisses a near-match false positive", () => {
    const subject: CaseSubject = {
      id: "subject-4",
      caseId: "case-1",
      role: "primary_subject",
      entityType: "organization",
      displayName: "Acme Analytics",
      aliases: []
    };

    const candidate = buildCandidate({
      sourceEntityId: "entity-4",
      sourceListId: "ofac-cons",
      entityType: "organization",
      queryName: subject.displayName,
      primaryName: "Acme Shipping Group",
      score: 0.7
    });

    expect(
      assessSanctionsCandidate({
        subject,
        candidate
      }).matchState
    ).toBe("no_hit");
  });

  it("creates a clean, unique set of identity variants", () => {
    const subject: CaseSubject = {
      id: "subject-5",
      caseId: "case-1",
      role: "primary_subject",
      entityType: "organization",
      displayName: "Acme Limited",
      legalName: "Acme Ltd.",
      aliases: ["ACME LIMITED", "Acme Limited"]
    };

    const variants = buildIdentityVariants(subject);

    expect(variants).toHaveLength(1);
    expect(variants[0]).toMatchObject({
      label: "Acme Limited",
      normalized: "acme"
    });
  });
});

describe("OFAC candidate retrieval", () => {
  it("surfaces a person candidate when the query omits one official name token", async () => {
    const testDb = await createTestPrisma();

    try {
      const source = getSourceProfile("ofac-sdn");
      if (!source) {
        throw new Error("Expected OFAC SDN source profile.");
      }

      const subject: CaseSubject = {
        id: "subject-6",
        caseId: "case-1",
        role: "primary_subject",
        entityType: "person",
        displayName: "Alisher Burkhanovich",
        legalName: "Alisher Burkhanovich",
        aliases: []
      };

      const snapshot = await loadOpenSanctionsSnapshot(source);
      const variants = buildIdentityVariants(subject);
      const candidates = await retrieveSanctionsCandidates(
        testDb.prisma,
        snapshot,
        subject,
        variants
      );

      const candidate = candidates.find(
        (entry) => entry.entity.sourceEntityId === "Q503147"
      );

      expect(candidate).toMatchObject({
        matchedAlias: "Alisher Burkhanovich Usmanov"
      });
      expect(candidate?.score).toBeGreaterThanOrEqual(0.84);
      expect(
        candidate
          ? assessSanctionsCandidate({
              subject,
              candidate
            }).matchState
          : null
      ).toBe("inconclusive");
    } finally {
      await testDb.cleanup();
    }
  });

  it("surfaces a person candidate when the query uses family-name-first order", async () => {
    const testDb = await createTestPrisma();

    try {
      const source = getSourceProfile("ofac-sdn");
      if (!source) {
        throw new Error("Expected OFAC SDN source profile.");
      }

      const subject: CaseSubject = {
        id: "subject-7",
        caseId: "case-1",
        role: "primary_subject",
        entityType: "person",
        displayName: "Usmanov Alisher Burkhanovich",
        legalName: "Usmanov Alisher Burkhanovich",
        aliases: [],
        jurisdiction: "RU"
      };

      const snapshot = await loadOpenSanctionsSnapshot(source);
      const variants = buildIdentityVariants(subject);
      const candidates = await retrieveSanctionsCandidates(
        testDb.prisma,
        snapshot,
        subject,
        variants
      );

      const candidate = candidates.find(
        (entry) => entry.entity.sourceEntityId === "Q503147"
      );

      expect(candidate).toBeTruthy();
      expect(candidate?.score).toBeGreaterThanOrEqual(0.86);
      expect(
        candidate
          ? assessSanctionsCandidate({
              subject,
              candidate
            }).matchState
          : null
      ).toBe("possible_hit");
    } finally {
      await testDb.cleanup();
    }
  });
});

function buildCandidate(input: {
  sourceEntityId: string;
  sourceListId: string;
  entityType: "person" | "organization";
  queryName?: string;
  primaryName: string;
  score: number;
  birthDates?: string[];
  countries?: string[];
}): RetrievedSanctionsCandidate {
  const variants = buildIdentityVariants({
    id: "variant-subject",
    caseId: "case-1",
    role: "primary_subject",
    entityType: input.entityType,
    displayName: input.queryName ?? input.primaryName,
    aliases: []
  });

  return {
    entity: {
      sourceListId: input.sourceListId,
      datasetKey: input.sourceListId,
      sourceEntityId: input.sourceEntityId,
      entityType: input.entityType,
      primaryName: input.primaryName,
      searchableNames: [input.primaryName],
      countries: input.countries ?? [],
      nationalities: [],
      birthDates: input.birthDates ?? [],
      addresses: [],
      registrationNumbers: [],
      taxNumbers: [],
      idNumbers: [],
      passportNumbers: [],
      programIds: [],
      sanctionPrograms: [],
      sourceUrls: []
    },
    matchedAlias: input.primaryName,
    matchStrategy: "official_name",
    score: input.score,
    variant: variants[0] ?? {
      label: input.primaryName,
      normalized: input.primaryName.toLowerCase()
    }
  };
}
