import { tool } from "ai";
import { z } from "zod";
import { createInvestigationAgent } from "./runtime";
import { enrichEntity, type EntityEnrichmentInput } from "./specialists/entity-enrichment";
import { analyzeOwnership, type OwnershipInput } from "./specialists/ownership";
import { analyzeKeyPersons, type KeyPersonInput } from "./specialists/key-person";
import { analyzeAdverseMedia, type AdverseMediaInput } from "./specialists/adverse-media";
import { generateNarrative, type NarrativeInput, type NarrativeOutput } from "./specialists/narrative";
import { reasonAboutSanctionsCandidates, type SanctionsReasoningInput } from "./sanctions-reasoning";
import type { EntityEnrichmentOutput } from "./specialists/entity-enrichment";
import type { OwnershipOutput } from "./specialists/ownership";
import type { KeyPersonOutput } from "./specialists/key-person";
import type { AdverseMediaOutput } from "./specialists/adverse-media";
import type { SanctionsReasoningOutput } from "./sanctions-reasoning";

export type CoordinatorSubjectContext = {
  name: string;
  legalName?: string;
  entityType: "person" | "organization";
  jurisdiction?: string;
  registrationNumber?: string;
  dateOfBirth?: string;
};

export type CoordinatorPriorPhaseContext = {
  sanctionsCandidates: SanctionsReasoningInput["candidates"];
  osintLeads: Array<{ leadType: string; title: string; url?: string }>;
  ownershipEdgeCount: number;
  policyRating?: string;
  searchResults: Array<{ title: string; url: string; content?: string; score?: number }>;
  researchContent?: string;
};

export type CoordinatorOutput = {
  narrative: NarrativeOutput;
  specialistOutputs: {
    entity_enrichment?: EntityEnrichmentOutput;
    ownership?: OwnershipOutput;
    key_person?: KeyPersonOutput;
    adverse_media?: AdverseMediaOutput;
    sanctions_reasoning?: SanctionsReasoningOutput;
  };
  coordinatorTrace: unknown[];
};

export async function runInvestigationCoordinator(
  subject: CoordinatorSubjectContext,
  priorPhase: CoordinatorPriorPhaseContext,
  triggeredSignals: string[],
  env?: NodeJS.ProcessEnv
): Promise<CoordinatorOutput> {
  const specialistOutputs: CoordinatorOutput["specialistOutputs"] = {};

  // Build entity enrichment tool
  const entityEnrichmentTool = tool({
    description:
      "Enrich the subject entity — confirm legal name, type, jurisdiction, registration number from web sources.",
    inputSchema: z.object({
      additionalSearchResults: z
        .array(z.object({ title: z.string(), url: z.string(), content: z.string().optional() }))
        .optional()
        .describe("Extra search results to include alongside prior results")
    }),
    execute: async ({ additionalSearchResults }) => {
      const input: EntityEnrichmentInput = {
        subjectName: subject.name,
        subjectLegalName: subject.legalName,
        entityType: subject.entityType,
        jurisdiction: subject.jurisdiction,
        registrationNumber: subject.registrationNumber,
        searchResults: [...priorPhase.searchResults, ...(additionalSearchResults ?? [])],
        env
      };
      const result = await enrichEntity(input);
      specialistOutputs.entity_enrichment = result;
      return result;
    }
  });

  // Build ownership analysis tool
  const ownershipTool = tool({
    description:
      "Analyze ownership structure — identify owners, UBO chain, control mechanisms from available sources.",
    inputSchema: z.object({
      focusQuery: z
        .string()
        .optional()
        .describe("Optional: specific ownership question to focus on")
    }),
    execute: async () => {
      const input: OwnershipInput = {
        subjectName: subject.name,
        entityType: subject.entityType,
        jurisdiction: subject.jurisdiction,
        registrationNumber: subject.registrationNumber,
        searchResults: priorPhase.searchResults,
        env
      };
      const result = await analyzeOwnership(input);
      specialistOutputs.ownership = result;
      return result;
    }
  });

  // Build key person tool
  const keyPersonTool = tool({
    description:
      "Analyze key persons (officers, directors, UBOs) — check against sanctions and adverse media.",
    inputSchema: z.object({
      persons: z
        .array(z.object({ name: z.string(), role: z.string(), nationality: z.string().optional() }))
        .describe("List of key persons to analyze")
    }),
    execute: async ({ persons }) => {
      const input: KeyPersonInput = {
        subjectName: subject.name,
        persons,
        sanctionsData: [], // populated by executor with OpenSanctions data
        searchResults: priorPhase.searchResults,
        env
      };
      const result = await analyzeKeyPersons(input);
      specialistOutputs.key_person = result;
      return result;
    }
  });

  // Build adverse media tool
  const adverseMediaTool = tool({
    description:
      "Search for and categorize adverse media — negative news, court records, regulatory actions over the past 10 years.",
    inputSchema: z.object({
      timeWindowYears: z.number().default(10).describe("Years to search back")
    }),
    execute: async ({ timeWindowYears }) => {
      const input: AdverseMediaInput = {
        subjectName: subject.name,
        entityType: subject.entityType,
        jurisdiction: subject.jurisdiction,
        timeWindowYears,
        searchResults: priorPhase.searchResults,
        researchContent: priorPhase.researchContent,
        env
      };
      const result = await analyzeAdverseMedia(input);
      specialistOutputs.adverse_media = result;
      return result;
    }
  });

  // Build sanctions reasoning tool
  const sanctionsReasoningTool = tool({
    description:
      "Re-evaluate ambiguous sanctions candidates using contextual reasoning — upgrade or downgrade possible_hit/inconclusive matches.",
    inputSchema: z.object({}),
    execute: async () => {
      if (priorPhase.sanctionsCandidates.length === 0) {
        return { revisedCandidates: [] };
      }
      const input: SanctionsReasoningInput = {
        subjectName: subject.name,
        subjectLegalName: subject.legalName,
        entityType: subject.entityType,
        jurisdiction: subject.jurisdiction,
        registrationNumber: subject.registrationNumber,
        dateOfBirth: subject.dateOfBirth,
        candidates: priorPhase.sanctionsCandidates,
        env
      };
      const result = await reasonAboutSanctionsCandidates(input);
      specialistOutputs.sanctions_reasoning = result;
      return result;
    }
  });

  // Build narrative tool (must be last)
  const narrativeTool = tool({
    description:
      "Generate the final investigation narrative report synthesizing all specialist findings. Call this last.",
    inputSchema: z.object({}),
    execute: async () => {
      const input: NarrativeInput = {
        subjectName: subject.name,
        entityType: subject.entityType,
        jurisdiction: subject.jurisdiction,
        triggeredSignals,
        priorPhaseContext: {
          sanctionsCandidateCount: priorPhase.sanctionsCandidates.length,
          confirmedHits: priorPhase.sanctionsCandidates.filter(
            (c) => c.matchState === "confirmed_hit" as string
          ).length,
          possibleHits: priorPhase.sanctionsCandidates.filter(
            (c) => c.matchState === "possible_hit" || c.matchState === "inconclusive"
          ).length,
          osintLeadCount: priorPhase.osintLeads.length,
          policyRating: priorPhase.policyRating
        },
        specialistOutputs: {
          entityEnrichment: specialistOutputs.entity_enrichment,
          ownership: specialistOutputs.ownership,
          keyPerson: specialistOutputs.key_person,
          adverseMedia: specialistOutputs.adverse_media,
          sanctionsReasoning: specialistOutputs.sanctions_reasoning
        },
        env
      };
      return generateNarrative(input);
    }
  });

  const systemPrompt = `You are an investigation coordinator for AML due diligence.
You have access to specialized tools to investigate the subject: entity enrichment, ownership analysis,
key person screening, adverse media research, sanctions reasoning, and narrative generation.

Risk signals that triggered this investigation: ${triggeredSignals.join(", ")}

Strategy:
1. Always start with entity_enrichment to confirm who you are investigating
2. Run adverse_media to identify negative news and court records
3. If ownership signals are present, run ownership analysis
4. If officers or directors are identified, run key_person analysis with those names
5. If there are sanctions candidates to re-evaluate, run sanctions_reasoning
6. ALWAYS end with write_narrative to generate the final report

Be decisive — don't run the same tool twice. Proceed efficiently.`;

  const agent = createInvestigationAgent({
    system: systemPrompt,
    tools: {
      entity_enrichment: entityEnrichmentTool,
      ownership: ownershipTool,
      key_person: keyPersonTool,
      adverse_media: adverseMediaTool,
      sanctions_reasoning: sanctionsReasoningTool,
      write_narrative: narrativeTool
    },
    maxSteps: 12,
    env
  });

  const result = await agent.generate({
    prompt: `Investigate subject: "${subject.name}" (${subject.entityType}${subject.jurisdiction ? `, ${subject.jurisdiction}` : ""}).

Triggered risk signals: ${triggeredSignals.join(", ")}.
Prior screening found: ${priorPhase.sanctionsCandidates.length} sanctions candidates, ${priorPhase.osintLeads.length} OSINT leads.

Run the appropriate specialist tools and generate a comprehensive investigation narrative.
You MUST call write_narrative as your final action.`
  });

  // Extract narrative from the last tool result
  const allToolResults = result.steps.flatMap((s) => s.toolResults ?? []);
  const narrativeStep = [...allToolResults]
    .reverse()
    .find((r: { toolName: string }) => r.toolName === "write_narrative") as
    | { toolName: string; output: unknown }
    | undefined;

  const narrative = narrativeStep?.output as NarrativeOutput | undefined;

  if (!narrative) {
    // Fallback: generate narrative directly if coordinator failed to call it
    const fallbackNarrative = await generateNarrative({
      subjectName: subject.name,
      entityType: subject.entityType,
      jurisdiction: subject.jurisdiction,
      triggeredSignals,
      priorPhaseContext: {
        sanctionsCandidateCount: priorPhase.sanctionsCandidates.length,
        confirmedHits: 0,
        possibleHits: priorPhase.sanctionsCandidates.length,
        osintLeadCount: priorPhase.osintLeads.length,
        policyRating: priorPhase.policyRating
      },
      specialistOutputs: {
        entityEnrichment: specialistOutputs.entity_enrichment,
        ownership: specialistOutputs.ownership,
        keyPerson: specialistOutputs.key_person,
        adverseMedia: specialistOutputs.adverse_media,
        sanctionsReasoning: specialistOutputs.sanctions_reasoning
      },
      env
    });

    return {
      narrative: fallbackNarrative,
      specialistOutputs,
      coordinatorTrace: result.steps
    };
  }

  return {
    narrative,
    specialistOutputs,
    coordinatorTrace: result.steps
  };
}
