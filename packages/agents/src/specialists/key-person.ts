import { z } from "zod";
import { generateStructuredObjectWithFallback } from "../runtime";

export type KeyPersonInput = {
  subjectName: string;
  persons: Array<{
    name: string;
    role: string;
    nationality?: string;
    dateOfBirth?: string;
  }>;
  sanctionsData: Array<{
    entityId: string;
    name: string;
    aliases: string[];
    programs: string[];
    nationalities: string[];
    birthDates: string[];
  }>;
  searchResults: Array<{
    title: string;
    url: string;
    content?: string;
    score?: number;
  }>;
  env?: NodeJS.ProcessEnv;
};

const personRiskSchema = z.object({
  name: z.string(),
  role: z.string(),
  sanctionsStatus: z.enum(["clean", "possible_match", "confirmed_match", "unknown"]),
  sanctionsMatchIds: z.array(z.string()),
  linkedEntities: z.array(z.string()),
  adverseMediaSummary: z.string().optional(),
  sources: z.array(z.string()),
  riskNotes: z.string().optional()
});

const keyPersonOutputSchema = z.object({
  persons: z.array(personRiskSchema),
  totalPersonsChecked: z.number(),
  sanctionsHits: z.array(z.string()),
  adverseLinks: z.array(z.string()),
  keyPersonSummary: z.string()
});

export type KeyPersonOutput = z.infer<typeof keyPersonOutputSchema>;

function buildHeuristicKeyPerson(input: KeyPersonInput): KeyPersonOutput {
  return {
    persons: input.persons.map((p) => ({
      name: p.name,
      role: p.role,
      sanctionsStatus: "unknown" as const,
      sanctionsMatchIds: [],
      linkedEntities: [],
      sources: []
    })),
    totalPersonsChecked: input.persons.length,
    sanctionsHits: [],
    adverseLinks: [],
    keyPersonSummary: "Heuristic fallback — key person analysis not performed."
  };
}

export async function analyzeKeyPersons(input: KeyPersonInput): Promise<KeyPersonOutput> {
  if (input.persons.length === 0) {
    return {
      persons: [],
      totalPersonsChecked: 0,
      sanctionsHits: [],
      adverseLinks: [],
      keyPersonSummary: "No key persons identified for analysis."
    };
  }

  const personList = input.persons
    .map((p) => `- ${p.name} (${p.role}${p.nationality ? `, ${p.nationality}` : ""})`)
    .join("\n");

  const sanctionsSample = input.sanctionsData
    .slice(0, 20)
    .map(
      (s) =>
        `- ID: ${s.entityId} | Name: ${s.name} | Aliases: ${s.aliases.slice(0, 3).join(", ")} | Programs: ${s.programs.join(", ")} | Nationalities: ${s.nationalities.join(", ")}`
    )
    .join("\n");

  const searchSummary = input.searchResults
    .slice(0, 6)
    .map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${(r.content ?? "").slice(0, 300)}`)
    .join("\n\n");

  return generateStructuredObjectWithFallback({
    system: `You are a sanctions and adverse media analyst reviewing key persons associated with a due diligence subject.
For each person: (1) check if they appear in the sanctions data provided, (2) identify any adverse media from search results,
(3) note any links to sanctioned entities, high-risk jurisdictions, or organized crime.
Be thorough but precise — flag possible matches rather than dismiss them if names or descriptions are similar.`,
    prompt: `Parent entity: ${input.subjectName}

Key persons to analyze (${input.persons.length}):
${personList}

Sanctions database entries (${input.sanctionsData.length} relevant entries):
${sanctionsSample || "No sanctions data available."}

Web search results:
${searchSummary || "No search results available."}

For each person, determine sanctions status and summarize any adverse media findings.`,
    schema: keyPersonOutputSchema,
    fallback: () => buildHeuristicKeyPerson(input),
    env: input.env
  });
}
