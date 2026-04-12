import { generateTextWithReasoning } from "../runtime";
import type { EntityEnrichmentOutput } from "./entity-enrichment";
import type { OwnershipOutput } from "./ownership";
import type { KeyPersonOutput } from "./key-person";
import type { AdverseMediaOutput } from "./adverse-media";
import type { SanctionsReasoningOutput } from "../sanctions-reasoning";

export type NarrativeInput = {
  subjectName: string;
  entityType: string;
  jurisdiction?: string;
  triggeredSignals: string[];
  priorPhaseContext: {
    sanctionsCandidateCount: number;
    confirmedHits: number;
    possibleHits: number;
    osintLeadCount: number;
    policyRating?: string;
  };
  specialistOutputs: {
    entityEnrichment?: EntityEnrichmentOutput;
    ownership?: OwnershipOutput;
    keyPerson?: KeyPersonOutput;
    adverseMedia?: AdverseMediaOutput;
    sanctionsReasoning?: SanctionsReasoningOutput;
  };
  env?: NodeJS.ProcessEnv;
};

export type NarrativeOutput = {
  executiveSummary: string;
  fullNarrative: string;
  keyFindings: Array<{
    category: "entity" | "ownership" | "adverse_media" | "key_person" | "sanctions";
    title: string;
    summary: string;
    severity: "low" | "medium" | "high" | "critical";
    sources: string[];
  }>;
  sources: Array<{
    title: string;
    url: string;
    domain: string;
    relevance: string;
  }>;
};

function collectAllSources(input: NarrativeInput): string[] {
  const urls: string[] = [];
  if (input.specialistOutputs.entityEnrichment?.sources) {
    urls.push(...input.specialistOutputs.entityEnrichment.sources);
  }
  if (input.specialistOutputs.adverseMedia?.incidents) {
    urls.push(...input.specialistOutputs.adverseMedia.incidents.map((i) => i.url));
  }
  if (input.specialistOutputs.keyPerson?.persons) {
    for (const p of input.specialistOutputs.keyPerson.persons) {
      urls.push(...p.sources);
    }
  }
  return [...new Set(urls.filter(Boolean))];
}

export async function generateNarrative(input: NarrativeInput): Promise<NarrativeOutput> {
  const entity = input.specialistOutputs.entityEnrichment;
  const ownership = input.specialistOutputs.ownership;
  const keyPerson = input.specialistOutputs.keyPerson;
  const adverseMedia = input.specialistOutputs.adverseMedia;
  const sanctionsReasoning = input.specialistOutputs.sanctionsReasoning;

  const entitySection = entity
    ? `Entity: ${entity.confirmedLegalName ?? input.subjectName} | Type: ${entity.entityType ?? input.entityType} | Jurisdiction: ${entity.jurisdiction ?? input.jurisdiction ?? "unknown"} | Reg#: ${entity.registrationNumber ?? "unknown"} | Confidence: ${(entity.confidence * 100).toFixed(0)}%`
    : `Entity: ${input.subjectName} (unverified)`;

  const ownershipSection = ownership
    ? `Ownership: ${ownership.owners.length} owner(s) identified | UBO chain: ${ownership.uboChain.join(" → ") || "not traced"} | Opaque: ${ownership.ownershipOpaque}`
    : "Ownership: not analyzed";

  const keyPersonSection = keyPerson
    ? `Key persons: ${keyPerson.totalPersonsChecked} checked | Sanctions hits: ${keyPerson.sanctionsHits.join(", ") || "none"} | Adverse links: ${keyPerson.adverseLinks.join(", ") || "none"}`
    : "Key persons: not analyzed";

  const adverseSection = adverseMedia
    ? `Adverse media: ${adverseMedia.incidents.length} incident(s) | Severity: ${adverseMedia.overallSeverity} | Court records: ${adverseMedia.courtRecords.length}`
    : "Adverse media: not analyzed";

  const sanctionsSection = sanctionsReasoning
    ? `Sanctions re-evaluation: ${sanctionsReasoning.revisedCandidates.map((c) => `${c.candidateId}→${c.revisedMatchState}(${(c.confidence * 100).toFixed(0)}%)`).join(", ") || "none"}`
    : "";

  const riskContext = `Prior screening: ${input.priorPhaseContext.confirmedHits} confirmed hits, ${input.priorPhaseContext.possibleHits} possible hits. Policy rating: ${input.priorPhaseContext.policyRating ?? "incomplete"}. Triggered signals: ${input.triggeredSignals.join(", ")}.`;

  const prompt = `Write a professional AML due diligence investigation report for the following subject.

SUBJECT: ${input.subjectName} (${input.entityType}${input.jurisdiction ? `, ${input.jurisdiction}` : ""})

INVESTIGATION FINDINGS:
${entitySection}
${ownershipSection}
${keyPersonSection}
${adverseSection}
${sanctionsSection ? sanctionsSection + "\n" : ""}
${riskContext}

Write the report in this structure:
1. EXECUTIVE SUMMARY (2-3 sentences, plain language risk assessment)
2. SUBJECT IDENTIFICATION (who they are, what they do, where incorporated)
3. OWNERSHIP & CONTROL STRUCTURE (who owns/controls the entity)
4. KEY PERSONS (officers, directors, UBOs — any red flags)
5. ADVERSE MEDIA & LEGAL RECORD (negative news, court proceedings, regulatory actions)
6. SANCTIONS ASSESSMENT (any sanctions list matches and their evaluation)
7. CONCLUSION & RECOMMENDED ACTION

Use professional compliance language. Cite sources where relevant. Be specific about what was found and what remains unknown.
Clearly distinguish between confirmed facts and indications requiring further investigation.`;

  const fullText = await generateTextWithReasoning({
    system: `You are a senior compliance analyst writing AML due diligence reports.
Your reports are used by financial institutions to make risk decisions.
Write in a professional, factual tone. Clearly state what is known, what is uncertain, and what needs follow-up.
Structure reports clearly with numbered sections. Do not speculate beyond the evidence provided.`,
    prompt,
    fallback: () => [
      "1. Executive Summary",
      `Gemini narrative generation is unavailable because no Google Generative AI API key is configured. This report is a structured fallback summary for ${input.subjectName}.`,
      "",
      "2. Subject Identification",
      entitySection,
      "",
      "3. Ownership & Control Structure",
      ownershipSection,
      "",
      "4. Key Persons",
      keyPersonSection,
      "",
      "5. Adverse Media & Legal Record",
      adverseSection,
      "",
      "6. Sanctions Assessment",
      sanctionsSection || "No sanctions reasoning output available.",
      "",
      "7. Conclusion & Recommended Action",
      riskContext
    ].join("\n"),
    env: input.env
  });

  // Parse executive summary (first paragraph after "1. EXECUTIVE SUMMARY")
  const execMatch = fullText.match(/executive summary[:\s\n]+([^\n]+(?:\n(?!\d\.)[^\n]+)*)/i);
  const executiveSummary = execMatch?.[1]?.trim() ?? fullText.split("\n")[0] ?? "";

  // Collect sources
  const allSourceUrls = collectAllSources(input);
  const sources = allSourceUrls.slice(0, 20).map((url) => {
    try {
      const domain = new URL(url).hostname.replace(/^www\./, "");
      return { title: domain, url, domain, relevance: "supporting source" };
    } catch {
      return { title: url, url, domain: url, relevance: "supporting source" };
    }
  });

  // Build key findings from specialist outputs
  const keyFindings: NarrativeOutput["keyFindings"] = [];

  if (adverseMedia && adverseMedia.incidents.length > 0) {
    const top = adverseMedia.incidents[0];
    if (top) {
      keyFindings.push({
        category: "adverse_media",
        title: top.title,
        summary: top.summary,
        severity: top.severity === "high" ? "high" : top.severity === "medium" ? "medium" : "low",
        sources: [top.url]
      });
    }
  }

  if (sanctionsReasoning) {
    for (const c of sanctionsReasoning.revisedCandidates) {
      if (c.revisedMatchState === "confirmed_hit" || c.revisedMatchState === "possible_hit") {
        keyFindings.push({
          category: "sanctions",
          title: `Sanctions match: ${c.candidateId}`,
          summary: c.rationale,
          severity: c.revisedMatchState === "confirmed_hit" ? "critical" : "high",
          sources: []
        });
      }
    }
  }

  if (ownership?.ownershipOpaque) {
    keyFindings.push({
      category: "ownership",
      title: "Opaque ownership structure",
      summary: ownership.ownershipSummary,
      severity: "medium",
      sources: []
    });
  }

  return { executiveSummary, fullNarrative: fullText, keyFindings, sources };
}
