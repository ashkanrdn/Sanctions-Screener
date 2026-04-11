# AML & Sanctions Due Diligence Platform
## Revised MVP Architecture & Build Spec

**Version:** 2.0  
**Date:** April 9, 2026  
**Status:** Working architecture draft after design review

**Implementation note:** This workspace now contains the M0-M1 foundation: monorepo bootstrap, Next.js + `shadcn/ui` web shell, worker bootstrap, shared contracts, and a Prisma-backed PostgreSQL data layer. This document is the architecture/spec baseline; the executor-facing build sequence lives in `/Users/ashkan.radnia/Desktop/DD/.omx/plans/aml-dd-mvp-implementation-plan.md`.

---

## 1. Product Boundary

This product starts as an **internal decision-support due diligence platform** for AML and sanctions investigations.

For MVP, the system:
- investigates an entity-centric case
- screens sanctions/watchlists
- resolves likely matches
- builds ownership and linked-party context
- gathers adverse media and corporate event intelligence
- produces a canonical JSON case record plus an internal report
- keeps the analyst in control of final conclusions

It is **not** an automated compliance decision system in MVP.

### Decision-system roadmap

The long-term goal is a compliance decision system, but decision authority should expand in stages:

1. **MVP:** suggested findings and risk rating, analyst decides.
2. **V1 decisioning:** deterministic referral to Enhanced Due Diligence / manual review.
3. **V2 decisioning:** deterministic reject/block for strong confirmed sanctions scenarios only.
4. **Later:** broader automated approvals/rejections after policy validation and governance.

---

## 2. Locked MVP Decisions

### Product and workflow

- Internal tool only
- Single policy profile, owned internally
- Entity-first workflow
- Single case owner
- One-time due diligence only; no continuous monitoring in MVP
- Internal report only
- Analyst can override with reason code + rationale
- System findings are immutable; analyst adds dispositions/notes
- Final reports are immutable, with versioned re-finalization

### Geography and source depth

- Full-depth corridor: **US / UK / EU + UAE**
- Iran in MVP: **exposure detection**, not direct registry deep dive
- Broader MENA in MVP: **exposure/search depth**, not full registry depth
- EU corporate depth in MVP: selected member-state registries only

### Sanctions/watchlists MVP scope

- OFAC SDN
- OFAC Non-SDN Consolidated
- US Consolidated Screening / BIS-related lists as needed for policy
- UK OFSI Financial Sanctions List
- UK Home Office Proscribed Organisations
- EU Consolidated Financial Sanctions List
- UN Security Council Consolidated List
- France Asset Freeze List
- UAE Local Terrorist List
- UAE CBUAE Targeted Financial Sanctions
- World Bank Debarred Firms & Individuals

### Registry/ownership MVP scope

- Companies House
- GLEIF
- SEC EDGAR
- France registry source
- Germany registry source
- UAE registry/playbook

### Matching and risk logic

- Deterministic risk engine
- Match states:
  - `confirmed_hit`
  - `possible_hit`
  - `no_hit`
  - `inconclusive`
- LLM-generated aliases expand search only; they do not prove identity
- Basic deterministic OFAC 50 Percent Rule support for explicit/simple chains
- Inferred control/UBO signals are leads, not confirmed facts

### OSINT subsystem

- Dedicated OSINT subsystem, not a generic browsing blob
- Bounded modes only:
  - early discovery
  - targeted follow-up
- MVP research tools:
  - Tavily Search
  - Tavily Extract
  - Tavily Crawl / Map
  - Tavily Research

### Agent memory

- Redis Agent Memory Server is a strong fit as an **adjunct memory layer**
- It should not replace canonical case storage
- It is a candidate for:
  - working memory for long-running agent/case sessions
  - reusable analyst and organization preferences
  - query and source-navigation memory
  - prior-case context retrieval where policy allows
  - long-term learned heuristics about disambiguation and source quality

### Agent architecture

- Deterministic workflow engine is the control plane
- Bounded AI agents are helpers
- AI SDK is the preferred agent layer for MVP
- LangGraph is deferred unless orchestration complexity later justifies it

---

## 3. MVP Outcome

An analyst can submit a company/entity case and receive:

1. a sanctions/watchlist screening result with deterministic match states
2. a linked-party and ownership view based on available official sources
3. a set of sourced findings and unresolved leads
4. a deterministic suggested risk rating
5. a versioned internal report
6. an evaluation-grade trace of how the system reached its result

---

## 4. What the MVP Is Not

- No client-facing portal
- No multi-tenancy
- No formal PEP screening product
- No automated approval/clearance decisions
- No continuous monitoring
- No broad computer-use browsing requirement
- No default LinkedIn/social scraping path
- No psychoprofiling or internal-message mining
- No direct Iranian registry automation

---

## 5. Architecture Overview

### High-level design

```text
Analyst UI
  -> App API / Case service
  -> Background workflow workers
  -> Deterministic policy engine
  -> Bounded AI agents
  -> Source connectors / parser jobs
  -> Prisma/PostgreSQL + object storage + yente/Elasticsearch
```

### Main components

1. **UI / App API**
   - case creation
   - screening profile summary
   - risk badge + case stage header
   - progress stream
   - analyst review/dispositions in a tri-pane review workspace
   - report generation/finalization
   - Next.js with `shadcn/ui` component primitives

2. **Workflow engine**
   - case phases
   - retries
   - source coverage tracking
   - checkpoints
   - event log
   - resumability at phase boundaries

3. **Deterministic services**
   - ingestion/parsers
   - entity normalization
   - match-state evaluation
   - ownership-chain calculation
   - 50% rule evaluation
   - risk rules

4. **Bounded AI agents**
   - retrieval variant expansion
   - uncertain-match assessment
   - adverse media / corporate event triage
   - translation
   - report writing

5. **OSINT subsystem**
   - Tavily web search
   - Tavily extraction
   - Tavily crawl / map
   - Tavily research
   - normalized lead output

6. **Data layer**
   - local Prisma-managed PostgreSQL database for cases, findings, decisions, events, and source coverage during MVP
   - Prisma as ORM/client layer
   - object storage for artifacts/documents/excerpts/translations
   - yente + Elasticsearch for sanctions/entity matching
   - shared source cache for official-source responses
   - optional Redis Agent Memory Server for non-canonical agent memory

### Deliberate MVP simplifications

- No Neo4j in critical MVP path
- No Temporal in MVP
- No giant autonomous orchestrator conversation
- No full browser-agent dependency for core completion
- Redis Agent Memory is optional in the first executable slice and must not become the system of record

---

## 6. Workflow Model

The investigation method remains canonical, but execution is dynamic and case-driven.

### Core phases

1. **Case Intake**
   - create case
   - capture mode: `quick_screen` or `enhanced_dd`
   - identify primary subject

2. **Identity & Variant Preparation**
   - normalize entity/person names
   - generate retrieval variants
   - capture original script where available

3. **Core Sanctions Screening**
   - screen primary subject across current source snapshots
   - create match candidates
   - evaluate match states

4. **Official Registry & Ownership Pass**
   - resolve company identity in relevant registry
   - fetch ownership/officer/control data
   - create linked subjects and ownership edges
   - screen linked parties

5. **OSINT Enrichment**
   - discover official filings/pages not yet connected
   - search for adverse media and corporate-event leads
   - verify or dismiss leads

6. **Risk Rule Evaluation**
   - compute blockers
   - compute deterministic suggested rating
   - decide whether analyst checkpoint is required

7. **Analyst Review**
   - review candidates/findings/leads
   - confirm/dismiss/override as needed

8. **Report Generation**
   - generate canonical JSON
   - generate internal report from canonical JSON
   - finalize as report version

### Checkpoint model

Checkpoints are **event-driven**, not just “pause every N steps”.

Pause when:
- a possible or inconclusive sanctions hit needs review
- ownership/control change is material and unresolved
- conflicting primary sources exist
- a LOW-risk blocker exists
- the case is ready for final review

### Screening UX lessons

The MVP should borrow several operator-facing UX lessons from mature screening tools without collapsing into a simple screening clone.

1. **Make the active screening profile visible**
   - show which source categories are active
   - show the current match policy / threshold summary
   - show the current risk-band summary
   - in MVP this can be a derived view from the versioned policy config, not a separate admin builder

2. **Use a tri-pane analyst review workspace**
   - left: subject/case summary, current risk badge, case stage, key entity facts
   - center: match candidates, findings, linked-party results, grouped by category
   - right: audit log and analyst actions

3. **Make candidate explainability obvious**
   - show why a candidate was returned
   - show matched fields, conflicting fields, and missing identifiers
   - show category/source badges and recommended next action

4. **Require analyst rationale where decisions matter**
   - dismissal, no-match, and override actions should require a reason code and note
   - rationale should appear in the audit timeline

5. **Use progressive disclosure**
   - show the decision-critical facts first
   - keep lower-value technical detail expandable
   - reduce cognitive load by grouping results into sanctions, warnings/watchlists, ownership/control, adverse media, and source gaps

### Memory boundary

If Redis Agent Memory Server is added, it should be used with strict boundaries:

- **Canonical / regulated records stay in Prisma**
  - case records
  - source coverage
  - findings
  - match candidates
  - ownership edges
  - risk decisions
  - reports
  - audit events

- **Memory server is for contextual enrichment**
  - working memory summaries for current case execution
  - long-term reusable memory about analyst preferences, prior investigative patterns, and source heuristics
  - retrieval of relevant prior context before agent steps

- **Do not let memory replace evidence**
  - memory retrieval can influence search strategy or analyst context
  - memory retrieval cannot be treated as a confirmed source in the final report

---

## 7. Agent System

### Control-plane principle

The workflow engine decides **what happens next**. Agents do bounded work inside that workflow.

### MVP agent roles

1. **Variant Expansion Agent**
   - input: subject seed data
   - output: retrieval variants only

2. **Match Assessment Agent**
   - input: subject + candidate + evidence
   - output: structured recommendation
   - no final authority

3. **Corporate Event / Adverse Media Triage Agent**
   - input: search results and extracted pages
   - output: categorized leads and follow-up targets

4. **Translation Agent**
   - input: excerpt or document text
   - output: translated artifact + warnings

5. **Report Writer Agent**
   - input: canonical JSON + template + analyst notes
   - output: internal report prose

### Explicit non-goals for agents

Agents do not:
- own case state
- own retries
- own final risk rating
- own final match state
- mutate the ownership graph silently
- browse arbitrarily without workflow approval

---

## 8. OSINT Subsystem

### Purpose

The OSINT subsystem enriches case investigations with bounded lead discovery and verification. It is not a free-form internet crawler.

### Modes

1. **Early discovery**
   - find official registries, filings, and identity clues
2. **Targeted follow-up**
   - investigate unresolved ownership signals, adverse media, or ambiguous matches

### MVP tool stack

- **Tavily Search**: primary discovery
- **Tavily Extract**: clean content extraction from URLs
- **Tavily Crawl / Map**: site structure discovery and bounded crawling
- **Tavily Research**: deeper multi-step research when needed

### Lead model

OSINT outputs normalized `Lead` records, not raw tool payloads.

Lead types:
- `official_registry`
- `official_filing`
- `adverse_media`
- `corporate_event`
- `court_record`
- `possible_related_party`
- `ownership_signal`
- `identity_disambiguation`
- `other`

### Lead lifecycle

```text
discover -> verify -> convert or dismiss
```

Leads may convert into:
- findings
- ownership edges
- source coverage records
- subjects

---

## 9. Data Strategy

### Sanctions/watchlists

Use an **OpenSanctions-compatible architecture** where useful, but do not depend on OpenSanctions bulk data for MVP completion.

MVP rule:
- if usable free data is practically available, use it
- if it is not available, build direct parsers from official sources

### Official-source-first ingestion

Each source parser should be:
- idempotent
- versioned
- source-attributed
- independently fail-safe

Each run records:
- source id
- fetch time
- content hash / version label if available
- parser version
- normalized records produced
- error state if failed

### Shared source cache

Official-source responses may be cached and reused if allowed by source freshness policy. Findings remain case-local.

### Agent memory strategy

Redis Agent Memory Server is a viable future memory layer because its official docs describe:
- a two-tier memory system
- semantic, keyword, and hybrid search
- REST and MCP interfaces
- working memory plus long-term memory

Architectural recommendation:
- keep Prisma as the canonical case store
- use Redis Agent Memory only as auxiliary memory for agents and analyst context
- gate any cross-case retrieval behind policy and provenance rules

---

## 10. Canonical Schema

The platform should use an internal canonical schema that is FtM-compatible, but not FtM-only.

### Core resources

- `Case`
- `CaseSubject`
- `Lead`
- `Finding`
- `MatchCandidate`
- `OwnershipEdge`
- `SourceDefinition`
- `SourceSnapshot`
- `EvidenceArtifact`
- `SourceCoverage`
- `RiskDecision`
- `Report`
- `CaseEvent`

### 10.1 Case

```ts
type Case = {
  id: string;
  status:
    | "draft"
    | "queued"
    | "investigating"
    | "awaiting_analyst"
    | "ready_for_final_review"
    | "finalized"
    | "cancelled"
    | "failed";
  ownerUserId: string;
  mode: "quick_screen" | "enhanced_dd";
  policyVersion: string;
  primarySubjectId: string;
  sourceSnapshotSetId?: string;
  currentPhase?: string;
  finalRiskRating?: "low" | "medium" | "high" | "critical" | "incomplete";
  analystOverrideApplied: boolean;
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
};
```

### 10.2 CaseSubject

```ts
type CaseSubject = {
  id: string;
  caseId: string;
  role:
    | "primary_subject"
    | "linked_person"
    | "linked_entity"
    | "officer"
    | "director"
    | "shareholder"
    | "ubo"
    | "counterparty"
    | "candidate_match";
  entityType: "person" | "organization" | "vessel" | "aircraft" | "asset" | "unknown";
  displayName: string;
  legalName?: string;
  aliases: string[];
  jurisdiction?: string;
  registrationNumber?: string;
  lei?: string;
  website?: string;
  dateOfBirth?: string;
  nationality?: string[];
  addresses?: string[];
};
```

### 10.3 Lead

```ts
type Lead = {
  id: string;
  caseId: string;
  subjectId?: string;
  leadType:
    | "official_registry"
    | "official_filing"
    | "adverse_media"
    | "corporate_event"
    | "court_record"
    | "possible_related_party"
    | "ownership_signal"
    | "identity_disambiguation"
    | "other";
  title: string;
  summary?: string;
  url: string;
  sourceDomain: string;
  language?: string;
  jurisdictionHint?: string;
  discoveredBy: "google_api" | "jina_search" | "exa" | "analyst";
  discoveredAt: string;
  relevanceScore?: number;
  status: "new" | "verified" | "dismissed" | "needs_follow_up" | "converted";
  verificationOutcome?: "confirmed_source" | "useful_but_unverified" | "not_relevant" | "duplicate" | "blocked" | "error";
  convertedToType?: "finding" | "ownership_edge" | "source_coverage" | "subject";
  convertedToId?: string;
  artifactRefs: string[];
  sourceRefs: string[];
};
```

### 10.4 Finding

```ts
type Finding = {
  id: string;
  caseId: string;
  subjectId?: string;
  category:
    | "sanctions"
    | "watchlist"
    | "ownership"
    | "associated_party"
    | "adverse_media"
    | "corporate_event"
    | "legal"
    | "source_gap"
    | "identity_ambiguity"
    | "analyst_note";
  status:
    | "system_generated"
    | "analyst_confirmed"
    | "analyst_dismissed"
    | "accepted_unverified"
    | "needs_follow_up"
    | "superseded";
  evidenceTier: "tier_1" | "tier_2" | "tier_3" | "tier_4" | "not_applicable";
  title: string;
  summary: string;
  sourceRefs: string[];
  artifactRefs: string[];
  relatedMatchCandidateIds: string[];
  relatedOwnershipEdgeIds: string[];
};
```

### 10.5 MatchCandidate

```ts
type MatchCandidate = {
  id: string;
  caseId: string;
  subjectId: string;
  sourceListId: string;
  sourceSnapshotId: string;
  sourceEntityId: string;
  queryVariant: string;
  matchState: "confirmed_hit" | "possible_hit" | "no_hit" | "inconclusive";
  reasoningLevel:
    | "exact_identifier"
    | "strong_biographical_corroboration"
    | "official_alias_match"
    | "alias_compatible"
    | "fuzzy_name_only"
    | "conflict_found"
    | "insufficient_data";
  scores: Record<string, number | undefined>;
  matchedFields: Record<string, unknown>;
  conflictingFields: Record<string, unknown>;
  missingFields: string[];
  assessmentSummary: string;
  recommendedAction: "accept_hit" | "analyst_review" | "dismiss_candidate" | "gather_more_identifiers";
  assessedBy: "rules" | "agent" | "analyst";
  assessedAt: string;
};
```

### 10.6 OwnershipEdge

```ts
type OwnershipEdge = {
  id: string;
  caseId: string;
  fromSubjectId: string;
  toSubjectId: string;
  relationshipType:
    | "shareholder"
    | "beneficial_owner"
    | "parent"
    | "subsidiary"
    | "director"
    | "officer"
    | "signatory"
    | "control_lead"
    | "corporate_event_lead";
  verificationState: "confirmed" | "candidate_lead" | "analyst_accepted_unverified" | "dismissed" | "unknown";
  percentage?: number;
  percentageBasis?: "direct" | "indirect" | "aggregate" | "unknown";
  effectiveDate?: string;
  endDate?: string;
  evidenceTier: "tier_1" | "tier_2" | "tier_3" | "tier_4" | "not_applicable";
  sourceRefs: string[];
  artifactRefs: string[];
};
```

### 10.7 SourceCoverage

```ts
type SourceCoverage = {
  id: string;
  caseId: string;
  sourceDefinitionId: string;
  sourceSnapshotId?: string;
  coverageState:
    | "not_applicable"
    | "not_searched"
    | "searched_no_result"
    | "found_result"
    | "blocked"
    | "unavailable"
    | "unsupported"
    | "stale"
    | "error";
  requiredByPolicy: boolean;
  blocksFinalLowRisk: boolean;
  searchedAt?: string;
  querySummary?: string;
};
```

### 10.8 RiskDecision

```ts
type RiskDecision = {
  id: string;
  caseId: string;
  policyVersion: string;
  rating: "low" | "medium" | "high" | "critical" | "incomplete";
  decisionType: "suggested_rating" | "low_blocker" | "mandatory_edd_referral" | "final_analyst_rating";
  ruleId: string;
  ruleInputs: Record<string, unknown>;
  output: Record<string, unknown>;
  rationale: string;
  createdAt: string;
  createdBy: "rules" | "analyst";
};
```

### 10.9 CaseEvent

```ts
type CaseEvent = {
  id: string;
  caseId: string;
  actorType: "system" | "agent" | "rules" | "analyst" | "worker";
  actorId?: string;
  eventType: string;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
};
```

### 10.10 Reports

- Canonical artifact: JSON
- Derived artifacts: PDF, DOCX
- Report writer uses canonical JSON + fixed template only
- Final report versions are immutable

---

## 11. API Surface

### Cases

```http
POST   /api/cases
GET    /api/cases/:caseId
PATCH  /api/cases/:caseId
POST   /api/cases/:caseId/start
POST   /api/cases/:caseId/cancel
GET    /api/cases/:caseId/review-summary
```

### Progress and timeline

```http
GET    /api/cases/:caseId/events
GET    /api/cases/:caseId/events/stream
```

### Case resources

```http
GET    /api/cases/:caseId/subjects
GET    /api/cases/:caseId/leads
GET    /api/cases/:caseId/findings
GET    /api/cases/:caseId/match-candidates
GET    /api/cases/:caseId/ownership-edges
GET    /api/cases/:caseId/source-coverage
GET    /api/cases/:caseId/risk-decisions
```

### Analyst actions

```http
POST   /api/cases/:caseId/findings/:findingId/disposition
POST   /api/cases/:caseId/match-candidates/:candidateId/disposition
POST   /api/cases/:caseId/ownership-edges/:edgeId/disposition
POST   /api/cases/:caseId/leads/:leadId/disposition
POST   /api/cases/:caseId/documents
POST   /api/cases/:caseId/sources
```

### Reports

```http
POST   /api/cases/:caseId/reports/draft
POST   /api/cases/:caseId/reports/finalize
GET    /api/cases/:caseId/reports
GET    /api/reports/:reportId/download?format=json|pdf|docx
```

---

## 12. Risk Model

### Deterministic principles

- Risk rating is not LLM-driven
- LLM confidence is not a compliance signal
- Rules consume structured evidence only

### Suggested ratings

- `critical`: confirmed sanctions hit, confirmed qualifying 50% ownership/control hit, or other policy-defined hard-stop conditions
- `high`: strong possible hit, strong linked-party sanctions risk, unresolved material ownership/control risk
- `medium`: material source gaps, unresolved adverse media / corporate-event concerns, identity ambiguity
- `low`: only when required checks are complete and no blockers remain
- `incomplete`: mandatory checks missing or source coverage insufficient

### LOW blockers

Block a clean LOW outcome when:
- identity is ambiguous
- a possible/inconclusive sanctions candidate remains unresolved
- required source coverage is missing
- ownership data required by policy is unavailable
- UAE/Iran exposure is detected and unresolved
- material corporate-event or adverse-media lead is unresolved

---

## 13. Reporting Model

### Internal report template

Fixed sections:
- Executive summary
- Subject identity
- Scope and source coverage
- Sanctions/watchlist screening
- Ownership and linked parties
- Adverse media and corporate event intelligence
- Source gaps and unresolved leads
- Deterministic risk rating
- Analyst conclusion
- Appendix

### Evidence handling

- Confirmed facts and unverified leads are clearly separated
- Rejected candidates are summarized when material and fully preserved in JSON/audit
- Negative searches are summarized in the report and fully recorded in audit data

---

## 14. Evaluation and Trace

### Primary MVP evaluation targets

1. **Match accuracy**
2. **Ownership-chain correctness**

### Golden set strategy

Start with:
- public sanctions cases
- public corporate/ownership examples
- synthetic near-match decoys

Add sanitized internal cases later.

### Evaluation trace

Retain enough signal to evaluate the system:
- replayable case inputs
- source snapshots / hashes
- agent/tool event log
- structured match assessments
- deterministic risk decisions
- analyst labels

Do not rely on raw chain-of-thought as the evaluation mechanism.

---

## 15. AI SDK vs LangGraph

### Recommendation

Use **AI SDK plus a custom deterministic workflow engine** for MVP.

### Why this fits MVP

- the workflow/control plane is already deterministic
- checkpoints are phase-based, not conversational
- agent tasks are bounded and narrow
- risk and matching logic are deterministic services
- the app already needs explicit case tables, events, and source coverage
- Tavily can cover the MVP web-search surface with fewer moving parts than a split Google/Jina/Exa stack

### Why LangGraph is deferred

LangGraph is attractive for:
- durable execution
- interrupts / human-in-the-loop
- graph-native orchestration

But in this MVP those benefits overlap with the Postgres-backed workflow system we already want to build. It adds orchestration framework weight before the product logic is proven.

### Re-evaluate LangGraph later if

- multi-agent orchestration becomes graph-heavy
- pause/resume semantics become deeply nested
- branching review loops become hard to manage in the app workflow
- long-running agent state becomes the dominant complexity

---

## 16. Build Plan

### Vertical Slice 1

Deliver a working UK-focused slice:

- create case
- screen subject against core sanctions sources
- use Companies House for registry + ownership/PSC data
- create linked subjects
- screen linked subjects
- produce deterministic match candidates and risk result
- generate canonical JSON + internal report draft
- store event log and audit artifacts

### Recommended implementation order

#### Phase 1: Foundations
- app skeleton
- auth
- case model
- event stream
- background worker
- object storage for artifacts

#### Phase 2: Source ingestion and matching
- sanctions source definitions
- first parsers/loaders
- source snapshot model
- yente/Elasticsearch integration
- match candidate generation

#### Phase 3: Registry and ownership
- Companies House connector
- linked-subject extraction
- ownership edge model
- simple 50% evaluator

#### Phase 4: OSINT subsystem
- Tavily search
- Tavily extract
- Tavily crawl / map
- Tavily research
- lead verification/conversion flow

#### Phase 4.5: Agent Memory (Optional)
- Redis Agent Memory proof of concept
- working-memory integration for long-running case execution
- memory retrieval boundaries and provenance rules
- no replacement of canonical case/audit records

#### Phase 5: Risk + review + reports
- deterministic policy engine
- analyst dispositions
- canonical JSON
- report writer agent
- PDF/DOCX renderers

#### Phase 6: Expansion
- GLEIF
- EDGAR
- France/Germany/UAE sources
- translation
- additional ownership/control logic

### Implementation handoff

This section is intentionally architecture-level. For implementation, use the companion execution plan:

- `/Users/ashkan.radnia/Desktop/DD/.omx/plans/aml-dd-mvp-implementation-plan.md`

That plan adds:
- target repository layout
- milestone-by-milestone deliverables
- target file/module boundaries
- verification gates for each milestone
- vertical-slice acceptance criteria

---

## 17. Open Items Remaining

These are still open, but no longer block architectural direction:

- exact freshness thresholds by source
- exact retention durations
- final Farsi/Persian handling beyond LLM-based retrieval expansion
- exact France/Germany/UAE registry connector strategy
- export-control list inclusion boundaries inside policy
- legal/governance choices for longer-term decision automation

---

## 18. Summary

The MVP should be built as a deterministic due-diligence platform with bounded agent helpers, not as a giant autonomous investigator.

The right spine is:
- case-driven workflow
- official-source-first evidence
- yente-backed matching
- deterministic risk rules
- normalized leads/findings/candidates/ownership edges
- analyst-controlled review
- canonical JSON with derived internal reports

That architecture is strong enough for MVP and clean enough to evolve into a real compliance decision system later.
