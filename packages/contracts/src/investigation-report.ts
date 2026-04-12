export type InvestigationSource = {
  title: string;
  url: string;
  domain: string;
  relevance: string;
};

export type InvestigationKeyFinding = {
  category: "entity" | "ownership" | "adverse_media" | "key_person" | "sanctions";
  title: string;
  summary: string;
  severity: "low" | "medium" | "high" | "critical";
  sources: string[];
};

export type SpecialistOutputs = {
  entity_enrichment?: {
    confirmedLegalName?: string;
    entityType?: string;
    jurisdiction?: string;
    registrationNumber?: string;
    confidence: number;
    sources: string[];
  };
  ownership?: {
    owners: Array<{
      name: string;
      role: string;
      ownershipPct?: number;
      nationality?: string;
      sanctionsRisk?: string;
    }>;
    uboChain: string[];
    totalKnownOwnership?: number;
    registryUrl?: string;
    confidence: number;
  };
  key_person?: {
    persons: Array<{
      name: string;
      role: string;
      sanctionsStatus: "clean" | "possible_match" | "confirmed_match" | "unknown";
      linkedEntities: string[];
      sources: string[];
    }>;
    totalPersonsChecked: number;
    sanctionsHits: string[];
    adverseLinks: string[];
  };
  adverse_media?: {
    incidents: Array<{
      date?: string;
      title: string;
      summary: string;
      url: string;
      category: string;
      severity: "low" | "medium" | "high";
    }>;
    courtRecords: string[];
    newsLinks: string[];
    timelineStart?: string;
    timelineEnd?: string;
  };
  sanctions_reasoning?: {
    revisedCandidates: Array<{
      candidateId: string;
      revisedMatchState: "confirmed_hit" | "possible_hit" | "inconclusive" | "no_hit";
      rationale: string;
      confidence: number;
    }>;
  };
};

export type InvestigationReport = {
  id: string;
  caseId: string;
  version: number;
  status: "draft" | "final";
  narrative: string;
  executiveSummary: string;
  keyFindings: InvestigationKeyFinding[];
  sources: InvestigationSource[];
  coordinatorTrace: unknown[];
  specialistOutputs: SpecialistOutputs;
  triggeredSignals: string[];
  generatedAt: string;
  generatedBy: string;
};
