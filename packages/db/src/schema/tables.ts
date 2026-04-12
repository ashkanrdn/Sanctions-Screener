export const tableNames = {
  users: "users",
  policies: "policies",
  cases: "cases",
  caseSubjects: "case_subjects",
  leads: "leads",
  findings: "findings",
  matchCandidates: "match_candidates",
  ownershipEdges: "ownership_edges",
  sourceDefinitions: "source_definitions",
  sourceSnapshots: "source_snapshots",
  evidenceArtifacts: "evidence_artifacts",
  sourceCoverage: "source_coverage",
  riskDecisions: "risk_decisions",
  caseEvents: "case_events",
  reports: "reports",
  investigationReports: "investigation_reports"
} as const;

export type TableName = (typeof tableNames)[keyof typeof tableNames];
