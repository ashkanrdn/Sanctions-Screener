# AML/DD MVP Implementation Plan (Rebased)

**Plan type:** Executor-facing implementation plan  
**Source architecture:** `/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md`  
**Supersedes for active execution:** `/Users/ashkan.radnia/Desktop/DD/.omx/plans/aml-dd-mvp-implementation-plan.md`  
**Date:** April 11, 2026

---

## Why This Rebase Exists

The historical OMX implementation plan was written when the repo had only the M0-M1 foundation and assumed the next major move would be broad sanctions ingestion followed by Companies House before explicit policy/review work.

The repo has since moved to an **available-data-first** delivery path:

- workflow shell and case API are implemented
- OpenSanctions fixture download and snapshot tracking are implemented
- OFAC SDN + CONS are active via explicit policy config
- deterministic PostgreSQL-trigram matching is implemented
- the worker writes `SourceSnapshot`, `SourceCoverage`, `MatchCandidate`, `Finding`, and `RiskDecision` records
- the review UI already renders evidence-first candidate/finding/coverage output

This document realigns milestone order, verification, and future expansion notes with the repo as it exists today.

---

## Current Status Snapshot

| Milestone | Status | Notes |
| --- | --- | --- |
| M0 | Complete | Repo bootstrap, app/worker shells, workspace tooling |
| M1 | Complete | Contracts, Prisma schema, repositories, persistence tests |
| M2 | Complete | Case API, worker progression, review shell, SSE event stream |
| M3 | Complete baseline | Available-data sanctions slice: OFAC-only active scope, deterministic matching, evidence persistence, review payload/UI |
| M4 | Implemented, closure pending | Analyst decisioning/review is materially landed; needs explicit closure proof and restart-safe verification |
| M5 | Next gated slice | Start only after `M4-close`; generalize policy semantics, then activate one dormant source under a new policy version |
| M6 | Partial bounded runtime | Registry/ownership phases exist in the workflow graph but are not milestone-complete |
| M7 | Partial bounded runtime | Bounded OSINT/lead generation exists, but the subsystem is not milestone-complete |
| M7.5 | Optional | Memory enrichment boundaries |
| M8 | Planned | Canonical JSON + internal reporting |

---

## Rebase Delta From the Historical Plan

### What changed

1. **M1 and M2 are no longer “future work.”**
   - They are part of the current baseline and should be treated as completed foundations.

2. **M3 is narrower but more real.**
   - The repo does not currently implement the historical “broad multi-jurisdiction + yente/Elasticsearch” path.
   - It does implement a production-shaped available-data slice using OpenSanctions local fixtures and PostgreSQL trigram retrieval.

3. **Policy/review work is materially landed.**
   - Explicit policy config, deterministic risk outputs, analyst review actions, and lead handling already exist.
   - The missing part is closure-grade proof, not first-pass analyst actionability.

4. **Coverage expansion still happens before registry/ownership, but only after `M4-close`.**
   - The repo already has dormant downloaded sanctions datasets.
   - Turning those on one at a time is lower risk than jumping directly into Companies House and ownership traversal.
   - First-source activation is blocked until source semantics move out of OFAC-specific hardcoding and into policy-owned classification/severity.

5. **Registry and OSINT already exist as bounded partial runtime behaviors.**
   - They are useful context for future work, but they should not be mistaken for milestone-complete M6/M7 delivery.

6. **Verification commands changed.**
   - Python ingest verification is currently `unittest`.
   - Matching tests now belong in the default Vitest suite.

### What stays true from the original plan

- Deterministic workflow/policy remains the control plane.
- Broader source expansion should remain incremental and well-verified.
- Reporting should still remain downstream of stable evidence and review primitives.

---

## Rebased Milestone Order

1. M0 bootstrap
2. M1 contracts + DB foundation
3. M2 workflow shell + case API
4. M3 available-data screening slice
5. M4 analyst decisioning + review completion
6. M5 coverage expansion from dormant sanctions sources
7. M6 registry / ownership vertical slice
8. M7 OSINT subsystem
9. M7.5 bounded memory (optional)
10. M8 canonical JSON + internal reporting

### Why this order

- The repo already has working sanctions evidence and risk suggestion primitives.
- The fastest path to a usable system is to let analysts act on those results before broadening source families.
- Dormant sanctions datasets are already downloaded and represented in policy/registry, making coverage expansion the lowest-friction next risk-reducing step.
- Registry/ownership work is still valuable, but it is not a prerequisite for finishing the current OFAC evidence loop.
- The approved next execution runway is not “all of M4, then all of M5”; it is two explicit gates:
  - `M4-close`
  - `M5.1-activate`

---

## Milestones

## M1: Contracts + DB Foundation

### Goal

Establish the canonical domain model and persistence layer.

### Status

Complete.

### Deliverables already present

- typed domain contracts
- Prisma schema for core resources
- repository helpers
- default seeded analyst/policy
- persistence tests across core resources

### Proof

- `packages/contracts/src/*`
- `packages/db/prisma/schema.prisma`
- `packages/db/src/repositories/*`
- `packages/db/tests/persistence.test.ts`

---

## M2: Workflow Shell + Case API

### Goal

Provide deterministic case orchestration and the analyst-facing case shell.

### Status

Complete baseline.

### Deliverables already present

- create/start/cancel case flows
- worker phase progression
- persisted case events
- review summary/detail APIs
- SSE event stream route
- tri-pane review shell
- visible screening profile summary

### Remaining caveat

- Crash/restart-at-phase-boundary resilience is not yet called out by a dedicated test and should be proven later.

---

## M3: Available-Data Screening Slice

### Goal

Make screening deterministic using the data already available in the repo before broadening jurisdictional scope.

### Scope

Active now:
- OFAC SDN
- OFAC CONS

Downloaded but dormant:
- OpenSanctions `sanctions`
- OpenSanctions `default`
- US Trade CSL
- US BIS Denied Persons

### Deliverables already present

- OpenSanctions fixture downloader with shared registry-backed config
- snapshot manifests and local fixture versioning
- policy-driven active source selection
- PostgreSQL trigram candidate retrieval
- deterministic candidate assessment
- `SourceSnapshot`, `SourceCoverage`, `MatchCandidate`, `Finding`, and `RiskDecision` persistence
- evidence-first review payload and UI

### Acceptance criteria

- source snapshots can be created from fixture data
- matching returns candidates for seeded cases
- deterministic match states cover:
  - confirmed hit
  - possible hit
  - no hit
  - inconclusive due to missing identifiers
- the review payload includes enough explainability for analyst judgment
- active scope is controlled by policy config, not by ad hoc code branching

### Verification

```bash
pnpm test
cd python/ingestion && PYTHONPATH=src python3 -m unittest discover -s tests -p "test_*.py"
```

---

## M4: Analyst Decisioning + Review Completion

### Goal

Close the already-implemented analyst decision loop with explicit lifecycle and restart-safe proof.

### Status

Implemented enough that it should no longer be treated as greenfield work, but not yet closed.

### Primary touchpoints

- `/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/cases/service.ts`
- `/Users/ashkan.radnia/Desktop/DD/apps/web/tests/case-service.test.ts`
- `/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/api-server.test.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/tests/workflow.test.ts`
- `/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/review-boundary.test.ts`
- `/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/review-idempotency.test.ts`

### Deliverables

- explicit proof that a case can move from create/start through `awaiting_analyst`, through analyst disposition, to final analyst review using the current API/service path
- proof that finding confirm/dismiss and lead verify/dismiss/convert flows remain functional end-to-end for the bounded closure phases
- proof that unresolved findings and unresolved leads block `low` final analyst rating
- proof that final analyst ratings remain append-only and visible via case events
- proof that repeated workflow ticks do not create duplicate review artifacts or bypass analyst gating

### Acceptance criteria

- closure proof is bounded to:
  - `identity_variant_preparation`
  - `core_sanctions_screening`
  - `risk_rule_evaluation`
  - `analyst_review`
- `registry_ownership_pass` and `osint_enrichment` are isolated, mocked, or treated as non-blocking for the closure gate
- unresolved findings and unresolved leads block a clean `low` analyst outcome
- analyst actions are visible in the audit timeline
- repeated ticks do not duplicate canonical review artifacts or bypass analyst gating within the bounded closure phases

### Verification

```bash
pnpm exec vitest run \
  apps/web/tests/case-service.test.ts \
  apps/worker/tests/api-server.test.ts \
  packages/workflow/tests/workflow.test.ts \
  apps/worker/tests/review-boundary.test.ts \
  apps/worker/tests/review-idempotency.test.ts
```

---

## M5: Coverage Expansion From Dormant Sanctions Sources

### Goal

Expand live coverage incrementally, one source at a time, only after policy semantics are generalized beyond OFAC-only assumptions.

### Status

Next gated slice after `M4-close`.

### Strategy

Generalize source semantics in the policy layer first, ship that change as a new policy version, then activate exactly one dormant source under that new version.

Recommended order:
1. `us-bis-denied`
2. `us-trade-csl`
3. explicit review of `sanctions`
4. explicit review of `default`

Use `us-trade-csl` first only if overlap/dedup pressure is the explicit objective for the slice.

### Deliverables

- source-by-source activation playbook
- versioned policy semantics for source class/severity mapping
- loader and seed support for the new policy version
- policy config updates for newly active source IDs under the new version
- matching/fixture verification for each activated source
- updated API/review-surface expectations for expanded active-source evidence
- updated review profile text for active vs dormant scope

### Acceptance criteria

- policy semantics are generalized beyond hardcoded `ofac-sdn` / `ofac-cons` handling without regressing current OFAC outcomes
- the activation slice runs under a new versioned policy record rather than mutating `policy.v1` in place
- OFAC SDN confirmed-hit remains `critical`
- OFAC CONS confirmed-hit remains `high`
- OFAC CONS unresolved/possible-hit remains `high`
- any active-source coverage gap still yields `incomplete`
- complete no-hit across the active set yields `low` only when coverage is complete
- a confirmed hit on the newly activated source cannot resolve to `low`
- each newly activated source has deterministic fixture coverage before activation
- coverage states are recorded even when a source returns no hit
- candidate explainability remains source-specific
- API/review-surface assertions are updated for the expanded active-source set, including policy version and source coverage/snapshot expectations
- broader aggregate collections are not activated without explicit scope review

### Verification

```bash
pnpm exec vitest run \
  packages/policy/tests/policy.test.ts \
  packages/policy/tests/source-activation-policy.test.ts \
  apps/worker/tests/api-server.test.ts \
  apps/worker/tests/source-activation-golden-cases.test.ts

cd python/ingestion && PYTHONPATH=src python3 -m unittest discover -s tests -p "test_*.py"
```

Run bounded registry/OSINT regression separately and non-gating:

```bash
pnpm exec vitest run apps/worker/tests/agentic-phases.test.ts
```

---

## M6: Registry / Ownership Vertical Slice

### Goal

Add registry resolution and ownership analysis after the core sanctions evidence loop is operational for the current available-data scope.

### Files to create

- `/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/registries/companies-house.ts`
- `/Users/ashkan.radnia/Desktop/DD/fixtures/companies-house/*`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases/registry-pass.ts`
- `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases/linked-party-screening.ts`
- `/Users/ashkan.radnia/Desktop/DD/fixtures/golden-cases/ownership/*`

### Deliverables

- registry lookup by company number/name
- linked subject creation
- ownership edge creation
- linked-party sanctions screening
- simple deterministic 50% evaluator for explicit ownership data

### Acceptance criteria

- linked officers/PSC become `CaseSubject` records
- linked-party screening creates additional `MatchCandidate`s where applicable
- unresolved ownership data creates `SourceCoverage` and/or `Finding` gaps instead of invented facts

### Verification

- connector tests using saved fixture payloads
- workflow tests for case -> registry pass -> linked-party screening
- one manual smoke test with a known public UK entity

---

## M7: OSINT Subsystem

### Goal

Add bounded enrichment after core evidence and analyst review loops are stable.

### Status

Bounded lead-generation/runtime support exists, but the milestone is not complete and should not gate `M4-close` or `M5.1-activate`.

### Deliverables

- normalized `Lead` creation
- lead verification/conversion flow
- official-source discovery
- adverse-media / corporate-event leads

### Verification

- connector contract tests with mocked responses
- workflow tests for lead discovery -> verification -> conversion

---

## M7.5: Agent Memory (Optional, Bounded)

### Goal

Support bounded context enrichment without changing the canonical evidence model.

### Constraint

Memory-derived context must never become confirmed evidence without source-backed verification.

---

## M8: Canonical JSON + Internal Reports

### Goal

Finish the investigator loop with canonical outputs and immutable reports.

### Constraint

Reporting stays downstream of stable evidence, review, and policy primitives.

---

## Verification Matrix

| Milestone | Proof required |
| --- | --- |
| M0 | app + worker boot, workspace commands succeed |
| M1 | schema and repositories persist core resources |
| M2 | create/start case, worker advances phases, SSE event stream works |
| M3 | active-source screening runs end-to-end and matching tests pass |
| M4 | bounded closure-phase review flow is restart-safe and verified through analyst review |
| M5 | one newly activated source is shipped under a new policy version with fixture-backed semantic proof |
| M6 | registry resolution, linked subjects, and ownership edges are created deterministically |
| M7 | OSINT leads normalize, verify, and convert cleanly |
| M8 | canonical JSON and internal reports generate reproducibly |

---

## Repo Verification Commands

Use these commands as the default verification baseline for the current repo:

```bash
pnpm install
pnpm -r --if-present typecheck
pnpm lint
pnpm build
pnpm test
cd python/ingestion && PYTHONPATH=src python3 -m unittest discover -s tests -p "test_*.py"
```

Notes:
- `pnpm test` now includes the matching suite in `packages/matching/tests`.
- Keep source-specific fixture tests alongside any new source activation work.

---

## Coverage Expansion Notes

### Current active scope

- `ofac-sdn`
- `ofac-cons`

### Current dormant but downloaded scope

- `opensanctions-sanctions`
- `opensanctions-default`
- `us-trade-csl`
- `us-bis-denied`

### How activation works

- The registry remains the inventory of known/downloadable sources.
- The policy config controls which of those sources are active for live screening and what risk semantics apply to each source class/severity.
- To expand coverage, change policy `activeSourceIds` intentionally, preserve existing OFAC behavior, and add verification for the new source set.

### Why this is documented now

When the team later revisits broader coverage, this plan should explain:

- why the repo initially narrowed live scope to available, verified data
- which sources were already downloaded but held dormant
- how to reactivate them safely without redesigning the workflow
- why registry/ownership and OSINT were deferred behind the core sanctions evidence loop

---

## Finalized Remaining Tasks

1. **`M4-close`**
   - add bounded closure tests
   - add explicit review-boundary proof
   - add repeated-tick / idempotency proof

2. **`M5.1-activate`**
   - add versioned policy-owned source semantics
   - preserve current OFAC behavior
   - activate exactly one dormant source under the new policy version

3. **Continue M5 one source at a time**
   - default first activation: `us-bis-denied`
   - use `us-trade-csl` first only when overlap/dedup pressure is the explicit goal

4. **Then return to full M6 and M7 completion**
   - canonical registry / ownership slice
   - milestone-complete OSINT subsystem

## Recommended Next Move

Treat **`M4-close` followed by `M5.1-activate`** as the active execution runway.

Reason:
- the repo already has usable analyst review mechanics, so the real missing work is closure proof
- source expansion is still the right next product move, but only after policy semantics stop being OFAC-specific
- this keeps the available-data-first path intact without skipping ahead to registry/ownership or reporting
