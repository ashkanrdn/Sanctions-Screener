# AML/Sanctions Due Diligence Agentic Platform — Design Spec
**Date:** 2026-04-06
**Status:** Draft — awaiting user approval

---

## Context

Building an internal MVP agentic platform for AML/sanctions due diligence. Given a subject (entity or individual), the platform autonomously searches all relevant sources, compiles raw data, resolves identity, detects discrepancies, and outputs a structured report. Primary use case: sanctions screening + AML compliance of entities and people, with jurisdiction-based regulatory lens (US, EU, UK, etc.) but global entity search.

**Key constraints:**
- MVP = internal tool, free sources only initially
- Vercel AI SDK (TypeScript) for agent orchestration
- OpenSanctions ecosystem (Python microservices) for data layer
- Scale-in-mind but no premature resource allocation

---

## Core Architecture

```
INPUT
  name + jurisdiction lens + entity type + supporting docs
     │
     ▼
NAME RESOLUTION AGENT (TypeScript / AI SDK)
  camel-tools (Arabic/Farsi) · BGN/PCGN (Russian) · Pinyin (Chinese)
  Jaro-Winkler + Soundex baseline · legal entity suffix normalization
  Output: canonical + variants[] + scripts[] + languages[]
     │
     ▼
ORCHESTRATOR AGENT (TypeScript / AI SDK · generateText + tools · maxSteps:20)
  Dispatches tools based on input + confidence scores from results
     │
     ├──────────────────────────────────────────┐
     ▼                                          ▼
TIER 1 TOOLS (always run)            TIER 2 TOOLS (conditional)
Local sanctions DB query             ComplyAdvantage (PEP/adverse media)
yente matching API                   Sayari (opaque RU/CN/IR ownership)
GLEIF LEI API                        Wirescreen (Chinese entities)
Companies House API + cache          SPARK-Interfax (Russian entities)
SEC EDGAR API                        Kharon (50% rule ownership chains)
OpenCorporates API
ICIJ Neo4j (local)
GDELT news API                       TIER 3 TOOLS (red flag only)
                                     IntelX (deep web / leaks)
                                     DarkOwl (dark web)
                                     CourtListener (US litigation)
                                     UK National Archives API (UK courts)
     │
     ▼
ANALYSIS AGENT (TypeScript / AI SDK · generateObject → Zod schema)
  Deduplication · ownership chain traversal · OFAC 50% rule
  Discrepancy detection · risk scoring · gap analysis
     │
     ▼
REPORT GENERATOR
  JSON (structured, machine-readable, source-attributed)
  PDF/Word (LLM narrative via RAG + graph context — NOT reasoning on data)
```

---

## OpenSanctions Ecosystem Integration

**Key insight:** OpenSanctions has already solved the hardest parts of the data layer. We borrow their entire stack as microservices rather than rebuilding.

```
BORROW / REUSE                    PURPOSE
─────────────────────────────────────────────────────────────────────────
yente (Python/FastAPI)            Search + bulk matching API
                                  ElasticSearch backend, FtM entities
                                  Self-hosted on-premises (data privacy)
                                  Endpoints: /search, /match, /reconcile

followthemoney (Python lib)       Entity schema / data model
                                  Person, Company, Vessel, Sanction,
                                  Ownership, Directorship, CryptoWallet
                                  Use as canonical data model for ALL
                                  entities stored in our system

nomenklatura (Python lib)         Entity deduplication
                                  Graph-based resolver + "Judgements"
                                  Blocking index for candidate generation
                                  Human-in-the-loop dedup UI

rigour (Python lib)               Data cleaning + validation
                                  Name normalization, country codes,
                                  corporate/tax identifiers, address fmt

eu_journal (Python)               EU Official Journal tracker
                                  Catches new EU designations 21 days
                                  before FSF database publishes them
                                  CRITICAL for EU jurisdiction lens

opensanctions/opensanctions       Reference for crawler/parser patterns
                                  (each source has a zavod crawler)
                                  Copy parsing patterns for OFAC, UN,
                                  UK, CA, AU sources
```

**Architecture split:**
```
Python layer (microservices):
  · yente — search/matching service  (port 8000)
  · ingestion pipeline — cron jobs, parsers, normalizers
  · eu_journal tracker — EU OJ monitor

TypeScript / AI SDK layer:
  · orchestrator agent
  · name resolution agent
  · analysis agent
  · report generator
  · (future) web UI / API
```

---

## Data Ingestion Layer

### Strategy: Local DB for sanctions lists, Live API for registries

Sanctions lists are bulk file downloads — query at search time is impossible. Ingest, normalize, index locally. Corporate registries are proper APIs — query live.

### Ingestion Pipeline

```
SCHEDULER (cron)
     │
     ▼
SOURCE FETCHER (per-source module, pattern from opensanctions crawlers)
     │
     ▼
PARSER (XML / CSV / JSON / HTML depending on source)
     │
     ▼
NORMALIZER → followthemoney entity model
     │
     ▼
RIGOUR → clean names, codes, identifiers
     │
     ▼
NOMENKLATURA → deduplicate across sources
     │
     ▼
PostgreSQL (local DB) + ElasticSearch (yente index)
```

### Free Sources to Ingest (MVP Phase 1)

**Primary aggregator (replaces 10+ individual integrations):**

| Source | What | Format | Freq | Notes |
|--------|------|--------|------|-------|
| OpenSanctions bulk download | 320+ lists normalized | FtM JSON / CSV | Daily | Commercial licence req for production use. Self-host yente. |

**Supplement with direct ingestion (for freshness / coverage gaps):**

| # | List | Agency | Format | Freq | URL |
|---|------|--------|--------|------|-----|
| 1 | OFAC SDN List | US Treasury | XML/CSV | 3-4x/wk | ofac.treasury.gov |
| 2 | OFAC Non-SDN Consolidated | US Treasury | XML/CSV | Weekly | ofac.treasury.gov |
| 3 | US CSL API (11 lists: BIS Entity, DPL, UVL, MEU, ITAR, State nonprolif, etc.) | US Gov | JSON REST | Daily | trade.gov/consolidated-screening-list |
| 4 | EU FSF + EUR-Lex OJEU | EU Commission | XML + HTML parse | Daily + real-time | eeas.europa.eu + eur-lex.europa.eu |
| 5 | UN Security Council List | UN | XML | Irregular | un.org |
| 6 | UK Financial Sanctions List (UKSL) | OFSI/HM Treasury | CSV/XML | Weekly | gov.uk |
| 7 | UK Home Office Proscribed Orgs | Home Office | Web | Monthly | gov.uk |
| 8 | Canada Consolidated Sanctions | Global Affairs CA | CSV | Weekly | international.gc.ca |
| 9 | Australia DFAT Consolidated Sanctions | DFAT | CSV | Weekly | dfat.gov.au |
| 10 | World Bank Debarment List | World Bank | CSV/API | Monthly | worldbank.org |
| 11 | UAE Local Terrorist List | EOCN | Web | Weekly | uaeiec.gov.ae |
| 12 | UAE CBUAE TFS | CBUAE | Web | Weekly | centralbank.ae |
| 13 | Singapore MAS TFS | MAS | Web/PDF | Weekly | mas.gov.sg |
| 14 | Singapore IMC-TD | MHA | Web | Monthly | mha.gov.sg |
| 15 | Hong Kong UNATMO | Security Bureau | Web | Monthly | sb.gov.hk |
| 16 | Brazil COAF | COAF | Web | Monthly | gov.br/coaf |
| 17 | Argentina UIF | UIF | Web | Monthly | argentina.gob.ar |
| 18 | South Africa FIC | FIC | Web | Monthly | fic.gov.za |
| 19 | Turkey MASAK | MASAK | Web | Monthly | masak.hmb.gov.tr |
| 20 | Saudi Arabia SAFIU | SAFIU | Web | Monthly | safiu.gov.sa |
| 21 | Japan FEFTA / METI | MOF/MOFA/METI | Web | Monthly | mof.go.jp |
| 22 | South Korea MOFA Sanctions | MOFA/MOTIE | Web | Monthly | mofa.go.kr |
| 23 | France DGT Asset Freeze | DGT | Web | Monthly | gels-avoirs.dgtresor.gouv.fr |

**One-time imports (static / reference data):**
| Source | Format | Notes |
|--------|--------|-------|
| ICIJ Offshore Leaks | Neo4j dump | Panama/Pandora/Paradise Papers. Frozen 2020. Import once. |

**Live API queries at runtime (Tier 1 always-run):**
| Source | What | Rate Limit | Auth | Cost |
|--------|------|-----------|------|------|
| GLEIF LEI | Corp ownership + parent/child | 60 req/min, batch 50 | None | Free |
| Companies House UK | UK companies + officers | 600/5min + streaming | API key | Free |
| SEC EDGAR | US public companies, filings | 10 req/sec, no CORS | None | Free |
| OpenCorporates | 220M+ companies, 145 jurisdictions | ~200/mo free | API key | Freemium |
| GDELT | Global multilingual news (65+ langs) | 1 req/5sec, 250 results | None | Free |

### Local DB Schema

Entities stored using FollowTheMoney schema. Core tables:

```sql
-- Canonical entity (normalized, deduplicated)
entities (
  id            TEXT PRIMARY KEY,   -- FtM canonical ID
  schema        TEXT,               -- Person / Company / Vessel / etc.
  caption       TEXT,               -- display name
  properties    JSONB,              -- all FtM properties
  datasets      TEXT[],             -- which source lists
  last_seen     TIMESTAMP,
  first_seen    TIMESTAMP,
  -- Search indexes:
  search_vector TSVECTOR            -- pg full-text
)
CREATE INDEX ON entities USING GIN(properties jsonb_path_ops);
CREATE INDEX ON entities USING GIN(search_vector);
-- + pg_trgm index on caption for fuzzy match

-- Name variants table for fast variant lookup
entity_names (
  entity_id  TEXT REFERENCES entities(id),
  name       TEXT,
  lang       TEXT,
  script     TEXT,
  name_type  TEXT  -- primary / alias / weak
)
CREATE INDEX ON entity_names USING GIN(to_tsvector('simple', name));
```

---

## Name Resolution Pipeline

```
INPUT: raw name + entity type + known country/jurisdiction

STEP 1 — NORMALIZATION
  · Unicode NFC normalization
  · Strip honorifics: Hajji, Dr, Al-, bin, binti, Sheikh, Mirza (as prefix)
  · Legal entity suffix normalization:
      OOO / ООО → LLC
      GmbH → LLC
      S.A. / S.A.S. → Corp
      etc.
  · Whitespace + punctuation standardization
  · Library: rigour (opensanctions/rigour)

STEP 2 — SCRIPT DETECTION + TRANSLITERATION
  · Detect: Latin / Arabic / Cyrillic / CJK / Farsi/Persian
  · Arabic/Farsi → camel-tools (CAMeL Tools)
      → ALA-LC romanization + Buckwalter + common variant forms
      → Note: single Arabic name can have 112 English spellings
  · Cyrillic → BGN/PCGN (no diacritics simplified)
      → Normalize Russian legal prefixes: ООО, ОАО, ЗАО
  · CJK → Pinyin (store original Hanzi — critical: DO NOT discard)
      → Surname-first AND given-name-first forms
  · Persian: handle morpheme affixes (Tehrani, Mirza, Hajji)
      → OFAC SDN XML has culture-specific name-part tags — parse these

STEP 3 — VARIANT GENERATION
  · Arabic: top-5 romanization forms
  · Russian: gendered variants (Petrov/Petrova, Petrovskiy/Petrovskaya)
  · Chinese: surname-first + given-name-first
  · All: al- / bin/bint / von / de particle variants
  · Legal entities: with/without legal suffix
  Output: canonical + variants[]  (typically 3–15 variants)

STEP 4 — CANDIDATE RETRIEVAL
  · Query yente /match endpoint with all variants
  · yente uses ElasticSearch + FtM secondary field scoring
  · Returns top-N candidates with initial scores

STEP 5 — PAIRWISE SCORING
  · String: Jaro-Winkler (primary) + Levenshtein (secondary)
  · Phonetic: Soundex + Double Metaphone (multilingual)
  · Secondary fields: DOB (25%), nationality (15%), address, passport/ID
  · Score = name(50%) + DOB(25%) + nationality(15%) + identifiers(10%)
  · Reference: OFAC "Assessing Name Matches" qualitative algorithm

STEP 6 — CONFIDENCE TIERS
  ≥ 0.90  HIGH — auto-flag, trigger Tier 2 escalation
  0.50–0.89  REVIEW — human analyst queue
  < 0.50  LOW — no match (logged)
```

---

## Orchestrator Agent (AI SDK)

```typescript
const result = await generateText({
  model: anthropic('claude-sonnet-4-5'),
  system: ORCHESTRATOR_SYSTEM_PROMPT,
  tools: {
    // Tier 1 — always available
    querySanctionsList: tool({
      description: 'Fuzzy search local sanctions DB + yente across all ingested lists',
      parameters: z.object({
        names: z.array(z.string()),
        entityType: z.enum(['person', 'company', 'vessel']),
        jurisdictionLens: z.string().optional()
      }),
      execute: async (args) => queryYente(args)
    }),
    queryGLEIF: tool({ ... }),
    queryCompaniesHouse: tool({ ... }),
    queryEDGAR: tool({ ... }),
    queryOpenCorporates: tool({ ... }),
    queryICIJ: tool({ ... }),          // local Neo4j
    queryGDELT: tool({ ... }),

    // Tier 2 — orchestrator decides to call based on Tier 1 results
    queryComplyAdvantage: tool({ ... }),
    querySayari: tool({ ... }),
    queryWirescreen: tool({ ... }),

    // Tier 3 — red flag only
    queryIntelX: tool({ ... }),
    queryCourtListener: tool({ ... }),
    queryUKCourts: tool({ ... }),

    // Pass to analysis
    compileFindings: tool({ ... })
  },
  maxSteps: 20
})
```

**Orchestrator escalation logic (in system prompt):**
```
After Tier 1:
  IF any hit confidence ≥ 0.70 → dispatch Tier 2 (ComplyAdvantage minimum)
  IF offshore jurisdiction in results → dispatch Sayari
  IF Chinese entity detected → dispatch Wirescreen
  IF Russian/CIS entity → dispatch SPARK-Interfax
  IF confidence all < 0.40 → skip Tier 2, note in gap analysis

After Tier 2:
  IF PEP hit OR dark web mention requested → dispatch Tier 3
  IF US nexus + litigation risk → dispatch CourtListener
  IF UK nexus → dispatch UK National Archives API
```

---

## Analysis Agent

```typescript
const analysis = await generateObject({
  model: anthropic('claude-sonnet-4-5'),
  schema: z.object({
    riskScore: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    sanctionsHits: z.array(SanctionsHitSchema),
    ownershipChain: z.array(OwnershipLinkSchema),
    discrepancies: z.array(DiscrepancySchema),
    gaps: z.array(GapSchema),
    summary: z.string()
  }),
  prompt: buildAnalysisPrompt(allSourceResults)
})
```

**Analysis tasks:**
1. Deduplicate hits across sources (same OFAC entity appearing in OpenSanctions + direct OFAC pull = one finding)
2. Ownership chain traversal via ICIJ Neo4j + GLEIF parent/child + OpenCorporates
3. OFAC 50% Rule: calculate aggregate indirect ownership — flag if sanctioned party owns ≥50% anywhere in chain
4. Discrepancy detection:
   - Address conflict (EU registration but operational address in sanctioned country)
   - Ownership contradiction (two sources show different UBO)
   - Date conflict (entity "dissolved" but active in another registry)
   - Name conflict (multiple aliases pointing to same entity with conflicting details)
5. Gap analysis: which sources returned no data and why it matters for risk conclusion
6. Overall risk score: LOW / MEDIUM / HIGH / CRITICAL

**LLM role: narrative only (RAG pattern)**
- Graph context (structured findings) fed as input to LLM
- LLM generates readable prose for the report
- LLM does NOT reason on raw data, does NOT make match decisions
- All entity resolution is deterministic (yente + pairwise scoring)

---

## Report Output

### JSON (always generated)
```json
{
  "subject": { "name": "...", "type": "company", "jurisdictionLens": "EU" },
  "searchedAt": "ISO8601",
  "sourcesQueried": [...],
  "riskScore": "HIGH",
  "sanctionsHits": [
    {
      "source": "OFAC_SDN",
      "matchedName": "...",
      "confidence": 0.94,
      "program": "IRAN",
      "listDate": "...",
      "rawRecord": {...}
    }
  ],
  "ownershipChain": [...],
  "adverseMedia": [...],
  "discrepancies": [...],
  "gaps": [...],
  "conclusion": "..."
}
```

### PDF/Word report sections
1. Executive Summary
2. Scope of Search (sources checked, date, jurisdiction lens)
3. Findings by Category (sanctions, PEP, corporate, adverse media)
4. Ownership Chain (ASCII diagram)
5. Discrepancies & Conflicts
6. Information Gaps & Their Impact
7. Risk Conclusion

---

## Technology Stack

```
LAYER               TECHNOLOGY              NOTES
────────────────────────────────────────────────────────────────
Agent orchestration Vercel AI SDK v6        generateText + tools + prepareStep
LLM                 Anthropic Claude        claude-sonnet-4-6 (baseline); evaluate opus-4-6 for orchestrator
Search/matching     yente (self-hosted)     FastAPI + ElasticSearch 9, FtM 4.0 entities
Data model          followthemoney 4.0      FtM Python lib + schema (breaking changes from v3)
Data cleaning       rigour                  Names, codes, identifiers
Deduplication       nomenklatura            Graph resolver — batch/offline ONLY, not runtime
EU monitoring       EUR-Lex OJ RSS/Atom     Direct feed (eu_journal repo is not deployable)
Local DB            PostgreSQL              FtM entity store + pg_trgm fuzzy + audit log (append-only)
Graph DB            Neo4j 5.x              ICIJ data (v5 format) + ownership chains
Search index        ElasticSearch 9.x       Backing yente
Transliteration     camel-tools (Arabic)    Arabic ONLY — NOT Farsi
                    iuliia (Russian)        BGN/PCGN + BGN/PCGN_ALT schemas
                    pypinyin + opencc       Chinese: Hanzi→Pinyin + Trad↔Simp
                    [TBD] (Farsi/Persian)   BLOCKER — library not yet decided
Phonetic matching   jellyfish               DoubleMetaphone (NOT Soundex — English only)
Ingestion jobs      Python (cron)           One module per source, FtM 4.0 validated output
API layer           Node.js (Fastify/Next)  Calls yente + AI SDK agents
Report generation   docx (npm) + Puppeteer  Word via template + PDF via HTML render
Rate limiting       bottleneck (npm)        Wraps all external API calls + circuit breaker
```

---

## MVP Build Sequence (Corrected Dependency Order)

### Phase 0: Decisions + Prerequisites (no code — resolve blockers)
- [ ] 0a. Decide: OpenSanctions Internal Use licence vs. direct parsers only
- [ ] 0b. Decide: Farsi/Persian transliteration library
- [ ] 0c. Decide: claude-sonnet-4-6 vs. claude-opus-4-6 for orchestrator
- [ ] 0d. Decide: hosting platform (cloud vs. on-prem, data residency)
- [ ] 0e. Pin library versions: FtM 4.0, yente 4.x, ES 9.x, AI SDK v6
- [ ] 0f. GDPR DPIA scoping

### Phase 1a: Infrastructure Foundations
- [ ] 1a-1. PostgreSQL setup — FtM entity store + append-only audit log schema + pg_trgm
- [ ] 1a-2. ElasticSearch 9.x cluster setup
- [ ] 1a-3. Neo4j 5.x setup + ICIJ Offshore Leaks Neo4j v5 dump import (one-time)
- [ ] 1a-4. yente Docker deployment (empty index, verify /match + /search reachable)
- [ ] 1a-5. camel-tools Docker image build (validate Rust/CMake/Boost native deps early)

### Phase 1b: Data Ingestion Pipeline (depends on 1a)
- [ ] 1b-1. FtM 4.0 base entity parser + schema validator (all source parsers inherit from this)
- [ ] 1b-2. OFAC SDN + Non-SDN XML parser → FtM 4.0 entities
- [ ] 1b-3. US CSL API poller (11 lists, daily)
- [ ] 1b-4. EU FSF XML parser + EUR-Lex OJ RSS/Atom monitor (early EU designations)
- [ ] 1b-5. UN SC List XML parser
- [ ] 1b-6. UK UKSL CSV parser
- [ ] 1b-7. Canada, Australia, World Bank parsers
- [ ] 1b-8. Additional sources: UAE, Singapore, HK, Brazil, Turkey, South Africa, Saudi (monthly)
- [ ] 1b-9. OpenSanctions bulk feed ingestion (if licensed — replaces 1b-2 through 1b-8)
- [ ] 1b-10. nomenklatura xref + dedup run on initial dataset → yente ElasticSearch index
- [ ] 1b-11. Data freshness scheduler (per-source timestamps + incremental sync cron)
- [ ] 1b-12. Companies House streaming API subscriber + snapshot bulk load (local cache)

### Phase 2: Name Resolution Service (depends on 1a, 1b)
- [ ] 2a. rigour normalization pipeline (Unicode NFC, honorifics, legal suffixes)
- [ ] 2b. camel-tools Arabic transliteration microservice (FastAPI wrapper)
- [ ] 2c. iuliia Russian BGN/PCGN transliteration
- [ ] 2d. pypinyin + opencc Chinese (Hanzi→Pinyin, Trad↔Simp, Wade-Giles)
- [ ] 2e. Farsi/Persian transliteration (library TBD from Phase 0)
- [ ] 2f. Variant generator (3–15 variants per entity)
- [ ] 2g. yente /match integration + pairwise confidence scoring (DoubleMetaphone via jellyfish)
- [ ] 2h. Unit tests against known sanctions entity name variants (Arabic, Russian, Chinese, Farsi)

### Phase 3: Live API Connectors (TypeScript, parallel with Phase 2)
- [ ] 3a. Rate limiter + circuit breaker wrapper (bottleneck npm — wraps all external calls)
- [ ] 3b. GLEIF LEI connector (batch 50/req, 60 req/min)
- [ ] 3c. Companies House REST connector (600/5min, uses Phase 1b-12 cache)
- [ ] 3d. SEC EDGAR connector (backend proxy, 10 req/sec)
- [ ] 3e. GDELT connector + secondary article fetch layer + LLM relevance filter
- [ ] 3f. OpenCorporates connector (Tier 2 only, 200 req/mo budget tracker)

### Phase 4: Agent Layer (TypeScript / AI SDK v6, depends on 2 + 3)
- [ ] 4a. Tool definitions: all Tier 1 connectors (Zod schemas, rate-limited execute)
- [ ] 4b. Orchestrator agent: generateText + tools + prepareStep context compression
        (prepareStep: summarize prior findings to fixed token budget before each step)
        (separate JSON accumulator for findings — NOT in conversation history)
- [ ] 4c. Escalation logic: confidence thresholds → Tier 2/3 tool dispatch
- [ ] 4d. Analysis agent: generateObject + Zod schema
        (OFAC 50% rule traversal, dedup, discrepancy detection, gap analysis)
- [ ] 4e. Audit log writer (every agent run → PostgreSQL append-only)
- [ ] 4f. JSON report schema finalization
- [ ] 4g. Report generator: docx (Word template) + Puppeteer (PDF via HTML)
        (LLM narrative via RAG: JSON findings as context → prose sections only)

### Phase 5: Internal UI
- [ ] 5a. Case input form (name, entity type, jurisdiction lens, supporting docs)
- [ ] 5b. Real-time progress (streamText → SSE)
- [ ] 5c. Report viewer (JSON + PDF/Word download)
- [ ] 5d. Admin review queue (flagged discrepancies, human judgement interface)
- [ ] 5e. Case history + audit log browser

---

## Paid Sources (Post-MVP, when volumes justify)

| Source | Trigger | Est. Cost |
|--------|---------|-----------|
| ComplyAdvantage | First paid add — PEP + real-time adverse media | $99+/mo |
| Sayari | Opaque ownership RU/CN/IR entities | ~£19k/yr |
| IntelX | Deep web / data breach exposure | €7k/yr |
| Kharon | OFAC 50% rule deep chains | Enterprise |
| Wirescreen | Chinese corporate data | Enterprise |
| SPARK-Interfax | Russian/CIS corporate | Enterprise |
| Refinitiv World-Check | Gold standard PEP/sanctions | $$$$  |

---

## Open Questions

1. **OpenSanctions licence** — BLOCKER. Budget Internal Use tier, or build direct parsers against individual source lists without OpenSanctions aggregation?
2. **Farsi/Persian transliteration** — BLOCKER. Which library/standard? (UNGEGN, python-arabica, custom lookup?)
3. **Orchestrator pattern** — one 20-step loop with prepareStep OR supervisor + specialized sub-agents? Sub-agents more debuggable, avoid context accumulation.
4. **Hosting** — cloud vs. on-prem (data residency affects GDPR DPIA timing)
5. **GDPR DPIA** — needed before processing personal data. Legal basis: Art 6(1)(c) (legal obligation) or 6(1)(f) (legitimate interests)?
6. **Latency SLA** — Tier 1 alone: 15–45 sec at current API rate limits. Tier 2 may add minutes. Does UI need async job queue?
7. **Report retention** — years for regulatory examination. Deletion policy for personal data in stored reports?
8. **Minimum match threshold** — below what confidence does the system request human clarification before generating a report?
