# AML/DD MVP Implementation Plan

**Plan type:** Executor-facing implementation plan  
**Source architecture:** `/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md`  
**Date:** April 9, 2026

---

## Plan Status

**Current state:** M0 and M1 are complete in this workspace.  
**Next milestone:** M2.

---

## Verified Inputs

The following inputs were read before producing this plan:

- `/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md`
- `/Users/ashkan.radnia/Desktop/DD/DD Tool - Official sources - Sheet1.csv`
- `/Users/ashkan.radnia/Desktop/DD/osint-skill-main/osint/SKILL.md`
- `/Users/ashkan.radnia/Desktop/DD/osint-skill-main/README.md`
- `/Users/ashkan.radnia/Desktop/DD/osint-skill-main/osint/references/tools.md`
- `/Users/ashkan.radnia/Desktop/DD/osint-skill-main/osint/references/content-extraction.md`

Current workspace fact:
- `/Users/ashkan.radnia/Desktop/DD` now contains the M0-M1 baseline: monorepo bootstrap, Next.js + `shadcn/ui` app shell, worker bootstrap, shared contracts, Prisma schema/client, and Prisma-backed persistence tests.

---

## Requirements Summary

Build a greenfield internal MVP for entity-focused AML/sanctions due diligence with:

- deterministic case workflow
- sanctions/watchlist screening
- linked-party and ownership analysis
- event-driven analyst checkpoints
- bounded Tavily-backed OSINT enrichment
- deterministic risk rules
- canonical JSON report + internal PDF/DOCX outputs
- evaluation-grade trace
- room for Redis-backed agent memory without making it the system of record

The first shippable slice must prove:
- case creation
- UK-focused sanctions screening
- Companies House registry enrichment
- linked-party screening
- deterministic match/risk outcomes
- report draft generation

The analyst UX for screening and review must also prove:
- visible current risk/stage header
- visible screening profile summary
- tri-pane case review layout
- candidate explainability
- audit-ready rationale capture for dismissals and overrides

---

## UX Lessons Applied

Using the screening-tool benchmark as a UX reference and applying the `critique` / `userinterface-wiki` lenses, these lessons are now part of the plan:

1. **Visible system status**
   - every case view should show current risk label, case stage, and screening status in the header

2. **Recognition over recall**
   - analysts should not need to remember which sources, thresholds, or categories are active; the review screen should show a screening profile summary inline

3. **Progressive disclosure**
   - decision-critical facts remain visible
   - technical detail is expandable, not dumped into the default view

4. **Tri-pane review flow**
   - left rail: subject summary and screening profile
   - center rail: candidates/findings grouped by category
   - right rail: audit log and analyst actions

5. **Mandatory rationale at high-stakes actions**
   - dismissals, no-match decisions, and overrides require a reason code and note

6. **Candidate explainability**
   - each candidate must show matched fields, conflicting fields, source/category badges, and recommended action

---

## ADR

### Decision

Implement the MVP as a **greenfield pnpm monorepo** with:
- TypeScript/Node for app, workflow, connectors, contracts, policy, reporting
- Next.js + `shadcn/ui` for the internal web UI foundation
- Python only for ingestion/parser utilities where the ecosystem is stronger
- Prisma as the ORM and schema contract layer
- local PostgreSQL for the M0/M1 foundation and testable development workflow
- Elasticsearch + yente for matching
- object storage for artifacts
- Tavily as the web research/search API surface
- optional Redis Agent Memory Server as an adjunct memory system
- AI SDK for bounded agent tasks only

### Drivers

1. Deterministic workflow and policy logic are the core product risk.
2. The workspace is greenfield, so layout must minimize future rewrites.
3. The first vertical slice must prove matching + ownership together, not as separate science projects.

### Alternatives considered

1. **Single Next.js app with everything inline**
   - Rejected because ingestion, worker execution, and matching concerns would blur quickly.

2. **Microservice-heavy architecture from day one**
   - Rejected because the repo is greenfield and the MVP needs tight iteration, not service sprawl.

3. **LangGraph-first orchestration**
   - Rejected for MVP because the workflow control plane is already deterministic and should live in explicit DB/job state.

### Why chosen

This layout gives the MVP:
- a clear domain model
- explicit workflow state
- room for Python ingestion
- bounded AI helpers
- enough separation to keep matching/risk/reporting logic testable

### Consequences

- The team must bootstrap repo tooling before feature work.
- Executor work should start from the domain contracts and DB shape, not the UI.
- Python is allowed, but only at the ingestion boundary.

### Follow-ups

- Revisit Neo4j only after SQL ownership traversal becomes a bottleneck.
- Revisit LangGraph only if orchestration branching becomes the dominant complexity.
- Keep the rich DD backend model, but adopt the benchmark product's clarity in configuration visibility, candidate review, and audit presentation.
- Keep Tavily as the primary web-research provider unless a later need forces provider-splitting.
- Keep Redis Agent Memory out of the canonical record path.

---

## Acceptance Criteria

The MVP plan is complete only if all of the following become true:

1. An analyst can create a UK entity case and start an investigation.
2. The system screens the entity against configured sanctions/watchlist snapshots.
3. The system resolves the entity in Companies House and extracts officers/PSC/shareholding data where available.
4. The system creates linked subjects and ownership edges, then screens linked parties.
5. The system produces deterministic `MatchCandidate`, `Finding`, `SourceCoverage`, and `RiskDecision` records.
6. The system emits an event stream that shows progress and analyst checkpoints.
7. The system generates canonical JSON and an internal draft report from that JSON.
8. Fixture/golden-case tests cover:
   - true hit
   - near match / false positive
   - no-hit
   - simple ownership chain
   - unresolved ownership gap
9. The case review screen shows:
   - a risk/stage header
   - a screening profile summary
   - tri-pane review layout
   - candidate explanation fields
   - mandatory rationale capture for dismissals/overrides

---

## Target Repository Layout

These are **target files/directories to create**. They do not exist yet.

```text
/Users/ashkan.radnia/Desktop/DD/
  apps/
    web/
      package.json
      next.config.ts
      src/app/
      src/server/api/
      src/components/
    worker/
      package.json
      src/index.ts
      src/jobs/
  packages/
    contracts/
      src/
        case.ts
        subject.ts
        lead.ts
        finding.ts
        match-candidate.ts
        ownership-edge.ts
        source.ts
        risk-decision.ts
        event.ts
        report.ts
    db/
      prisma/
        schema.prisma
      src/prisma.ts
      src/prisma-apply.ts
      src/repositories/
    workflow/
      src/phases/
      src/engine/
      src/events/
    policy/
      src/rules/
      src/config/
    connectors/
      src/sanctions/
      src/registries/
      src/osint/
    memory/
      src/
    matching/
      src/
    reporting/
      src/
    agents/
      src/
  python/
    ingestion/
      pyproject.toml
      src/
      tests/
  fixtures/
    sanctions/
    companies-house/
    golden-cases/
  package.json
  pnpm-workspace.yaml
  tsconfig.base.json
  .env.example
  README.md
```

---

## Implementation Principles

1. Start with the **domain and persistence model**, not the UI.
2. Treat the first UK entity slice as the proving ground for all abstractions.
3. Use fixtures before live source expansion whenever it reduces ambiguity.
4. Keep AI tasks bounded and side-effect free.
5. Never let report generation invent facts beyond canonical JSON.

---

## Milestones

## M0: Repo Bootstrap [Completed]

### Goal

Create a runnable greenfield workspace with shared TypeScript config, worker/app separation, local Prisma-backed storage, and test/lint/typecheck commands.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/package.json`
- `/Users/ashkan.radnia/Desktop/DD/pnpm-workspace.yaml`
- `/Users/ashkan.radnia/Desktop/DD/tsconfig.base.json`
- `/Users/ashkan.radnia/Desktop/DD/.env.example`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/package.json`
- `/Users/ashkan.radnia/Desktop/DD/apps/worker/package.json`
- `/Users/ashkan.radnia/Desktop/DD/packages/*/package.json`
- `/Users/ashkan.radnia/Desktop/DD/python/ingestion/pyproject.toml`
- `/Users/ashkan.radnia/Desktop/DD/packages/db/prisma/schema.prisma`

### Deliverables

- one command to install JS deps
- one command to generate Prisma client
- one command to materialize the local database
- one command each for lint, typecheck, unit tests
- empty app and worker processes that boot

### Acceptance criteria

- `pnpm install` succeeds
- `pnpm db:generate` succeeds
- `pnpm db:push` succeeds
- `pnpm typecheck` succeeds
- `pnpm test` succeeds with placeholder tests
- `apps/web` and `apps/worker` both start without runtime crashes

### Verification

```bash
pnpm install
pnpm db:generate
pnpm db:push
pnpm typecheck
pnpm test
```

---

## M1: Domain Contracts + Database [Completed]

### Goal

Encode the canonical schema from the architecture doc as shared contracts, Prisma models, and Prisma-backed repositories.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/case.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/subject.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/lead.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/finding.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/match-candidate.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/ownership-edge.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/source.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/risk-decision.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/event.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/contracts/src/report.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/db/prisma/schema.prisma`
- `/Users/ashkan.radnia/Desktop/DD/packages/db/src/prisma.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/db/src/prisma-apply.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/db/src/repositories/*`

### Deliverables

- typed domain contracts
- Prisma schema for all core resources
- Prisma client and local schema-apply flow
- seed data for one analyst user and one policy version

### Acceptance criteria

- all core resources from the architecture doc are represented in schema and contracts
- the Prisma schema can materialize a clean local database from scratch
- repository code can create/read a `Case` and append a `CaseEvent`
- `Case`, `Lead`, `Finding`, `MatchCandidate`, `OwnershipEdge`, `SourceCoverage`, and `RiskDecision` all have tests for basic persistence

### Verification

```bash
pnpm typecheck
pnpm db:generate
pnpm db:push
pnpm test --filter contracts
pnpm test --filter db
```

---

## M2: Workflow Skeleton + Case API

### Goal

Build the deterministic workflow shell and the analyst-facing case API before integrating live data.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/engine/*`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases/*`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/events/*`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/api/cases/*`
- `/Users/ashkan.radnia/Desktop/DD/apps/worker/src/jobs/case-runner.ts`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/app/cases/*`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/case-header.tsx`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/screening-profile-summary.tsx`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/review-workspace.tsx`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/audit-log-panel.tsx`

### Deliverables

- create case
- start/cancel case
- event log append
- worker picks up case and advances phase state
- SSE event stream endpoint
- case header with current risk badge and case stage
- screening profile summary block derived from policy/source config
- tri-pane review-shell layout with left summary, center review region, right audit log

### Acceptance criteria

- `POST /api/cases` creates a case and primary subject
- `POST /api/cases/:caseId/start` enqueues workflow execution
- worker writes `CaseEvent`s as phases change
- `GET /api/cases/:caseId/events/stream` streams persisted events
- crash/restart at phase boundary does not lose the case
- case detail view shows current risk label and case stage in the header
- case detail view shows screening profile summary without requiring the analyst to navigate away
- case detail view uses three distinct regions: subject summary, review results, audit/actions

### Verification

- API tests for create/start/cancel
- workflow unit tests for phase transitions
- manual smoke test: create case -> start -> observe stream

---

## M3: Sanctions Ingestion + Matching Foundation

### Goal

Make screening deterministic before adding ownership and UI complexity.

### Scope

Start with fixture-backed and sample live ingestion for:
- OFAC SDN
- UK OFSI
- EU Consolidated
- UN Consolidated

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/python/ingestion/src/sanctions/*`
- `/Users/ashkan.radnia/Desktop/DD/python/ingestion/tests/*`
- `/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/sanctions/*`
- `/Users/ashkan.radnia/Desktop/DD/packages/matching/src/*`
- `/Users/ashkan.radnia/Desktop/DD/fixtures/sanctions/*`
- `/Users/ashkan.radnia/Desktop/DD/fixtures/golden-cases/matching/*`

### Deliverables

- source definitions and source snapshots
- sanctions parser pipeline
- yente/Elasticsearch indexing path
- deterministic candidate generation
- `MatchCandidate` creation and rule-driven match state assignment
- candidate rows/cards with source/category badges, matched fields, conflicting fields, and recommended action

### Acceptance criteria

- source snapshots can be created from fixture data
- matching returns candidates for seeded cases
- golden tests cover:
  - confirmed hit
  - possible hit
  - no hit
  - inconclusive due to missing identifiers
- match assessment agent may enrich recommendation, but rules own `matchState`
- the review payload for a candidate includes enough context for an analyst to explain why it is or is not the same entity

### Verification

```bash
pytest python/ingestion/tests
pnpm test --filter matching
```

---

## M4: Companies House Vertical Slice

### Goal

Prove entity resolution, linked-subject creation, and ownership analysis end-to-end using one registry.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/registries/companies-house.ts`
- `/Users/ashkan.radnia/Desktop/DD/fixtures/companies-house/*`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases/registry-pass.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases/linked-party-screening.ts`
- `/Users/ashkan.radnia/Desktop/DD/fixtures/golden-cases/ownership/*`

### Deliverables

- registry lookup by company number/name
- officer/PSC/shareholder extraction where available
- linked subject creation
- ownership edge creation
- linked-party sanctions screening
- simple deterministic 50% evaluator for explicit ownership data

### Acceptance criteria

- the system can resolve a UK entity against Companies House
- linked officers/PSC become `CaseSubject` records
- linked-party screening creates additional `MatchCandidate`s where applicable
- ownership edges reflect confirmed vs candidate states
- a simple 50% rule case passes fixture tests
- an unresolved ownership-data case creates `SourceCoverage` and/or `Finding` gaps instead of inventing facts

### Verification

- connector tests using saved fixture payloads
- workflow tests for case -> registry pass -> linked-party screening
- one manual smoke test with a known public UK entity

---

## M5: Deterministic Policy + Analyst Review

### Goal

Make the output reviewable and auditable before adding OSINT/report polish.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/policy/src/config/policy.v1.json`
- `/Users/ashkan.radnia/Desktop/DD/packages/policy/src/rules/*`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/api/dispositions/*`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/app/cases/[caseId]/review/*`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/candidate-list.tsx`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/decision-panel.tsx`

### Deliverables

- deterministic risk rules
- LOW blockers
- analyst dispositions for findings/candidates/ownership edges/leads
- override reasons and rationale
- explicit no-match / dismiss / approve actions with required rationale where applicable
- review UI grouped by compliance category: sanctions, watchlists/warnings, ownership/control, adverse media, source gaps
- audit panel that records analyst comment + actor identity + timestamp

### Acceptance criteria

- policy file is versioned and loaded explicitly
- each risk decision produces `RiskDecision` records with `ruleId`
- analyst actions create append-only `CaseEvent`s
- unresolved possible hit blocks a clean LOW rating
- analyst override requires reason code and rationale
- dismissal/no-match actions require analyst rationale
- the review workspace makes the rationale visible in the audit timeline

### Verification

- policy unit tests
- API tests for disposition endpoints
- end-to-end test: possible hit -> analyst review -> final risk rating

---

## M6: OSINT Subsystem

### Goal

Add bounded enrichment without turning the workflow into free-form browsing.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/osint/tavily.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases/osint-enrichment.ts`
- `/Users/ashkan.radnia/Desktop/DD/fixtures/golden-cases/osint/*`

### Deliverables

- normalized `Lead` creation
- lead verification/conversion flow
- discovery of official registry/filing links
- adverse media / corporate event leads
- Tavily-backed search/extract/crawl/research adapters

### Acceptance criteria

- raw provider payloads do not leak into domain records
- `Lead` objects can be verified, dismissed, or converted
- corporate-event leads remain leads unless confirmed
- source gaps are explicit when OSINT cannot verify a material claim
- Tavily is the single MVP web-research provider unless explicitly overridden

### Verification

- connector contract tests with mocked responses
- workflow tests for lead discovery -> verification -> conversion

---

## M6.5: Agent Memory (Optional, Bounded)

### Goal

Evaluate Redis Agent Memory Server as a bounded memory layer for agent context, without letting it become the canonical case store.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/memory/src/client.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/memory/src/prompts.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/memory/src/retrieval.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/engine/memory-context.ts`

### Deliverables

- working-memory retrieval for current case execution
- optional long-term memory lookup for analyst preferences and reusable investigative context
- clear provenance tags for memory-derived context
- explicit separation between memory-derived context and evidentiary findings

### Acceptance criteria

- memory retrieval can enrich agent context before workflow steps
- memory-derived context is never written as a confirmed finding without source-backed verification
- canonical case records remain in Prisma
- memory integration can be disabled without breaking the case workflow

### Verification

- integration tests for memory retrieval boundaries
- tests that memory-derived context does not bypass source verification rules

---

## M7: Canonical JSON + Internal Reports

### Goal

Finish the investigator loop with reproducible outputs.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/reporting/src/canonical-json.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/reporting/src/template.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/agents/src/report-writer.ts`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/api/reports/*`

### Deliverables

- canonical case JSON projection
- internal report template
- bounded report writer agent
- PDF/DOCX render path

### Acceptance criteria

- JSON is the canonical artifact
- report writer only consumes canonical JSON + analyst notes + template inputs
- report sections clearly separate confirmed facts from unverified leads
- rejected candidates and negative searches are retained in JSON/audit
- finalized reports are immutable and versioned

### Verification

- snapshot tests on canonical JSON
- report rendering tests
- manual smoke test: finalize report and download JSON/PDF/DOCX

---

## Representative Task Simulations

### Simulation 1: Executor starts M1 with the current repo

Current fact:
- the repo already contains M0/M1 foundation files, so implementation should start from M2

Result:
- any new implementation effort should begin with workflow + case API, not by redoing the foundation

Plan impact:
- the executor should not rewrite the repo bootstrap; they should build on the existing baseline

### Simulation 2: Executor implements Companies House connector

Needed context:
- which module owns registry connectors
- where linked subjects and ownership edges are written
- how success is verified

This plan now provides:
- target file path
- workflow phase ownership
- fixture location
- acceptance criteria

### Simulation 3: Executor builds report generation first

Risk:
- report generator would become the place where facts are reassembled ad hoc

Plan response:
- reporting is sequenced after policy/review and explicitly depends on canonical JSON projection

---

## Risks and Mitigations

### Risk 1: Matching logic drifts into agent judgment

Mitigation:
- match state remains rule-owned
- agent output is advisory and structured
- golden-case matching tests are required before expansion

### Risk 2: Ownership graph becomes speculative

Mitigation:
- confirmed vs candidate ownership states are explicit
- corporate news creates leads, not silent graph updates
- unresolved ownership produces source-gap findings instead of inferred truth

### Risk 3: OSINT expands scope too early

Mitigation:
- OSINT comes after the core deterministic slice
- Tavily is the single MVP provider
- leads must convert through verification

### Risk 4: Agent memory pollutes the evidence model

Mitigation:
- Redis Agent Memory is optional and bounded
- memory-derived context never becomes confirmed evidence on its own
- Prisma remains the canonical case and audit store

### Risk 5: Report generation outruns domain stability

Mitigation:
- canonical JSON is built before rich reports
- report writing is bounded and template-driven

### Risk 6: Greenfield repo setup delays core product work

Mitigation:
- M0 is explicit and intentionally small
- M1/M2 build reusable foundations instead of premature UI detail

---

## Verification Matrix

| Milestone | Proof required |
| --- | --- |
| M0 | app + worker boot, infra starts, lint/typecheck/test commands succeed |
| M1 | migrations run, repositories persist core resources |
| M2 | create/start case, worker advances phases, SSE event stream works |
| M3 | source snapshots load, golden matching cases pass |
| M4 | UK entity resolves, linked subjects and ownership edges created |
| M5 | deterministic risk decisions + analyst dispositions work |
| M6 | OSINT leads normalize, verify, and convert cleanly |
| M7 | canonical JSON and internal reports generate reproducibly |

---

## Execution Order

Do not reorder these major tracks:

1. M0 bootstrap
2. M1 contracts + DB
3. M2 workflow shell
4. M3 sanctions matching
5. M4 Companies House vertical slice
6. M5 policy + analyst review
7. M6 OSINT subsystem
8. M7 reporting

Reason:
- each later milestone depends on stable artifacts from the earlier one
- this avoids UI-first or report-first drift

---

## Top Improvements Applied vs. the Architecture Doc

1. Added explicit greenfield repo assumptions.
2. Added target repository layout and target file paths.
3. Added milestone-level deliverables and acceptance criteria.
4. Added verification gates and representative task simulations.
5. Added screening UX lessons: visible screening profile, tri-pane review flow, candidate explainability, and mandatory rationale.
6. Re-sequenced work so the first slice proves matching + ownership before broad source expansion.

---

## Final Recommendation

Treat `/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md` as the architecture contract and this file as the execution handoff.

If execution begins from this plan, the first concrete milestone should be **M0 + M1 only**. Do not start source connectors or report work before the domain contracts, database, and workflow skeleton exist.
