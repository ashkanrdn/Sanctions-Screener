import { generateTextWithReasoning } from "./runtime";

export type FinalHtmlReportInput = {
  case: {
    caseId: string;
    mode: string;
    status: string;
    policyVersion: string;
    finalRiskRating: string | null;
    createdAt: string;
    finalizedAt: string | null;
  };
  primarySubject: {
    id: string;
    displayName: string;
    legalName: string | null;
    entityType: string;
    jurisdiction: string | null;
    registrationNumber: string | null;
    aliases: string[];
  };
  findings: Array<{
    id: string;
    category: string;
    status: string;
    evidenceTier: string;
    title: string;
    summary: string;
    dispositionNote: string | null;
  }>;
  matchCandidates: Array<{
    id: string;
    sourceListId: string;
    matchState: string;
    reasoningLevel: string;
    assessmentSummary: string;
    score: number | null;
  }>;
  sourceCoverage: Array<{
    id: string;
    sourceDefinitionId: string;
    coverageState: string;
    querySummary: string | null;
    searchedAt: string | null;
  }>;
  riskDecisions: Array<{
    id: string;
    decisionType: string;
    rating: string;
    rationale: string;
    createdAt: string;
    createdBy: string;
  }>;
  leadSummary: Array<{
    id: string;
    leadType: string;
    title: string;
    summary: string | null;
    status: string;
    url: string;
  }>;
  ownershipAndControl: Array<{
    id: string;
    fromSubjectId: string;
    toSubjectId: string;
    relationshipType: string;
    verificationState: string;
    percentage: number | null;
  }>;
  analystDispositionSummary: {
    totalFindings: number;
    findingsWithDisposition: number;
    finalDecisionRationale: string | null;
  };
  investigationReport: {
    executiveSummary: string;
    narrative: string;
    keyFindings: Array<{
      category: string;
      title: string;
      summary: string;
      severity: string;
      sources: string[];
    }>;
    keySources: Array<{
      title: string;
      url: string;
      domain: string;
      relevance: string;
    }>;
    triggeredSignals: string[];
    traceSummary: string[];
  } | null;
  eventTraceSummary: Array<{
    eventType: string;
    summary: string;
    createdAt: string;
  }>;
};

export async function generateFinalHtmlReport(input: {
  report: FinalHtmlReportInput;
  downloadPath: string;
  env?: NodeJS.ProcessEnv;
}) {
  try {
    return await generateTextWithReasoning({
      env: input.env,
      system: `You generate a complete HTML due-diligence final report document.

Return only valid HTML beginning with <!DOCTYPE html>.
Use this exact section order:
1. Executive summary
2. Subject identification
3. Screening outcome
4. Ownership and control
5. Key persons and related parties
6. Adverse media and other leads
7. Source coverage and gaps
8. Final risk decision
9. Analyst rationale / dispositions
10. Appendix: compact evidence table + compact agent trace summary

Requirements:
- Produce a complete HTML document with head and body.
- Use a compliance-style, light-theme layout with restrained styling.
- Include a prominent download link pointing to the provided downloadPath.
- Keep appendix content compact.
- Do not invent facts not present in the input.
- If investigationReport is null, state that the final report is based on canonical case data only.`,
      prompt: JSON.stringify(
        {
          downloadPath: input.downloadPath,
          report: input.report
        },
        null,
        2
      ),
      fallback: () => renderFallbackHtml(input.report, input.downloadPath)
    });
  } catch {
    return renderFallbackHtml(input.report, input.downloadPath);
  }
}

function renderFallbackHtml(report: FinalHtmlReportInput, downloadPath: string) {
  const executiveSummary =
    report.investigationReport?.executiveSummary ??
    `Canonical case data indicates a ${report.case.finalRiskRating ?? "pending"} risk rating requiring final review.`;
  const finalDecision = report.riskDecisions.at(-1);

  return [
    "<!DOCTYPE html>",
    "<html lang=\"en\">",
    "<head>",
    "<meta charset=\"utf-8\" />",
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />",
    `<title>${escapeHtml(report.primarySubject.displayName)} final report</title>`,
    "<style>body{font-family:Arial,sans-serif;margin:32px;color:#111;background:#fff}header{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px}h1,h2{margin:0 0 12px}section{margin:20px 0}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d4d4d4;padding:8px;text-align:left;font-size:14px}a{color:#0f172a}</style>",
    "</head>",
    "<body>",
    `<header><div><h1>Final Due Diligence Report</h1><p>${escapeHtml(report.primarySubject.displayName)}</p></div><a href=\"${escapeHtml(downloadPath)}\">Download HTML</a></header>`,
    `<section><h2>Executive summary</h2><p>${escapeHtml(executiveSummary)}</p></section>`,
    `<section><h2>Subject identification</h2><p>${escapeHtml(report.primarySubject.displayName)} (${escapeHtml(report.primarySubject.entityType)})</p></section>`,
    `<section><h2>Screening outcome</h2><p>${escapeHtml(report.matchCandidates.map((candidate) => candidate.assessmentSummary).join(" "))}</p></section>`,
    `<section><h2>Ownership and control</h2><p>${escapeHtml(report.ownershipAndControl.map((edge) => `${edge.relationshipType} ${edge.percentage ?? "unknown"}%`).join("; ") || "No ownership data recorded.")}</p></section>`,
    "<section><h2>Key persons and related parties</h2><p>No dedicated key-person summary was generated for this MVP report.</p></section>",
    `<section><h2>Adverse media and other leads</h2><p>${escapeHtml(report.leadSummary.map((lead) => lead.title).join("; ") || "No leads recorded.")}</p></section>`,
    `<section><h2>Source coverage and gaps</h2><p>${escapeHtml(report.sourceCoverage.map((coverage) => `${coverage.sourceDefinitionId}: ${coverage.coverageState}`).join("; "))}</p></section>`,
    `<section><h2>Final risk decision</h2><p>${escapeHtml(finalDecision?.rating ?? report.case.finalRiskRating ?? "Not recorded")} - ${escapeHtml(finalDecision?.rationale ?? "No final rationale recorded.")}</p></section>`,
    `<section><h2>Analyst rationale / dispositions</h2><p>${escapeHtml(report.analystDispositionSummary.finalDecisionRationale ?? "No additional analyst disposition note recorded.")}</p></section>`,
    "<section><h2>Appendix: compact evidence table + compact agent trace summary</h2>",
    "<table><thead><tr><th>Evidence type</th><th>Summary</th></tr></thead><tbody>",
    ...report.findings.map((finding) => `<tr><td>Finding</td><td>${escapeHtml(finding.title)}</td></tr>`),
    ...report.matchCandidates.map((candidate) => `<tr><td>Candidate</td><td>${escapeHtml(candidate.assessmentSummary)}</td></tr>`),
    ...report.sourceCoverage.map((coverage) => `<tr><td>Coverage</td><td>${escapeHtml(`${coverage.sourceDefinitionId}: ${coverage.coverageState}`)}</td></tr>`),
    "</tbody></table>",
    `<p>${escapeHtml(report.investigationReport?.traceSummary.join(" | ") || report.eventTraceSummary.map((event) => event.summary).join(" | ") || "No compact trace summary available.")}</p>`,
    "</section>",
    "</body>",
    "</html>"
  ].join("");
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}
