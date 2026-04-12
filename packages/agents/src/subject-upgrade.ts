import type { CaseSubject } from "@aml-dd/contracts";

import {
  type EntityResolutionHypothesis,
  type RegistryDiscoveryResult,
  type SubjectUpgradeDecision,
  subjectUpgradeDecisionSchema
} from "./types";

export function evaluateExactOfficialSubjectUpgrade(input: {
  subject: CaseSubject;
  entityResolution: EntityResolutionHypothesis;
  registryDiscovery: RegistryDiscoveryResult;
}): SubjectUpgradeDecision {
  const winningCandidate = input.entityResolution.winningCandidates[0];

  if (input.entityResolution.winningCandidates.length !== 1 || !winningCandidate) {
    return subjectUpgradeDecisionSchema.parse({
      shouldUpgrade: false,
      reason: "Expected exactly one winning entity-resolution candidate."
    });
  }

  const winningRegistry = input.registryDiscovery.winningCandidates[0];
  if (!winningRegistry?.official) {
    return subjectUpgradeDecisionSchema.parse({
      shouldUpgrade: false,
      reason: "Expected an official registry or regulator candidate."
    });
  }

  if (!isExactNameMatch(input.subject, winningCandidate.legalName)) {
    return subjectUpgradeDecisionSchema.parse({
      shouldUpgrade: false,
      reason: "The official legal name did not exactly match the normalized subject name."
    });
  }

  if (input.subject.registrationNumber) {
    if (
      !winningCandidate.registrationNumber ||
      normalizeIdentifier(winningCandidate.registrationNumber) !==
        normalizeIdentifier(input.subject.registrationNumber)
    ) {
      return subjectUpgradeDecisionSchema.parse({
        shouldUpgrade: false,
        reason: "Registration number corroboration was available but did not match."
      });
    }
  } else if (input.subject.website) {
    if (!winningCandidate.website || !sameWebsite(input.subject.website, winningCandidate.website)) {
      return subjectUpgradeDecisionSchema.parse({
        shouldUpgrade: false,
        reason: "Website corroboration was available but did not match."
      });
    }
  }

  return subjectUpgradeDecisionSchema.parse({
    shouldUpgrade: true,
    reason: "Single exact official match with required corroboration.",
    legalName: winningCandidate.legalName,
    entityType: winningCandidate.entityType,
    jurisdiction:
      winningCandidate.incorporationJurisdiction ??
      input.entityResolution.incorporationJurisdiction,
    registrationNumber: winningCandidate.registrationNumber,
    website: winningCandidate.website,
    sourceUrl: winningCandidate.sourceUrl,
    sourceDomain: winningCandidate.sourceDomain
  });
}

function isExactNameMatch(subject: CaseSubject, legalName: string) {
  const candidates = [subject.displayName, subject.legalName, ...subject.aliases]
    .filter(Boolean)
    .map((value) => normalizeName(String(value)));

  return candidates.includes(normalizeName(legalName));
}

function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(ltd|limited|llc|inc|corp|corporation|company|co)\b/gi, "")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeIdentifier(value: string) {
  return value.replace(/[^a-zA-Z0-9]+/g, "").toUpperCase();
}

function sameWebsite(left: string, right: string) {
  return normalizeWebsite(left) === normalizeWebsite(right);
}

function normalizeWebsite(value: string) {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value.replace(/^https?:\/\//, "").replace(/^www\./, "");
  }
}
