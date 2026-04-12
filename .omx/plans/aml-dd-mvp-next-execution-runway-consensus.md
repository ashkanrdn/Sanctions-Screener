# AML/DD MVP Next Execution Runway Consensus Plan

**Plan type:** RALPLAN consensus execution plan  
**Date:** April 11, 2026  
**Status:** Approved by external critic on April 11, 2026  
**Primary inputs:** [aml-dd-mvp-implementation-plan-rebased.md](/Users/ashkan.radnia/Desktop/DD/aml-dd-mvp-implementation-plan-rebased.md:1), [purring-inventing-pine-revised.md](/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md:1), [aml-dd-mvp-next-execution-20260411T154110Z.md](/Users/ashkan.radnia/Desktop/DD/.omx/context/aml-dd-mvp-next-execution-20260411T154110Z.md:1)

## Requirements Summary

The next execution runway needs to reflect the repo as it exists now, not the stale milestone labels in the rebased roadmap. The analyst review loop is already materially implemented in the service/UI/test layers, including finding dispositions, lead verification and conversion, final analyst review submission, and blocking rules for unresolved findings and leads ([service.ts](/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/cases/service.ts:46), [case-service.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/web/tests/case-service.test.ts:69), [case-detail-client.tsx](/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/case-detail-client.tsx:74)).

The next plan also has to preserve the architecture/product intent: deterministic workflow and rules remain the control plane, bounded agents only generate helper outputs and leads, and new discovery becomes analyst-reviewed canonical data only after explicit conversion ([purring-inventing-pine-revised.md](/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md:49), [purring-inventing-pine-revised.md](/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md:81), [runtime.ts](/Users/ashkan.radnia/Desktop/DD/packages/agents/src/runtime.ts:5)).

The active roadmap still says `M4` is next ([aml-dd-mvp-implementation-plan-rebased.md](/Users/ashkan.radnia/Desktop/DD/aml-dd-mvp-implementation-plan-rebased.md:27)), but the repo evidence shows a more precise reality:

- `M4` is implemented enough that re-planning it as a greenfield milestone would be inaccurate.
- `M4` is not closed yet because closure-grade lifecycle and restart-safe verification are still thin.
- `M5` scaffolding exists in policy/registry, but first-source activation is unsafe until risk semantics are generalized beyond OFAC-specific source IDs ([index.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts:96)).
- `M6` and `M7` already appear in the workflow graph as bounded phases, but they are still partial runtime behaviors rather than milestone-complete vertical slices ([phases.ts](/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases.ts:3), [sanctions-executor.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/src/jobs/sanctions-executor.ts:82)).

## RALPLAN-DR Summary

### Principles

1. Deterministic workflow and policy remain authoritative for match states, blockers, and risk decisions.
2. Available-data-first scope expands only through explicit policy activation plus fixture-backed proof.
3. Lead-first expansion stays intact: agents propose leads and hypotheses, analysts decide what becomes canonical.
4. Milestones close on verification evidence, not on the mere presence of UI or service code.
5. The next runway should introduce only one new semantic variable at a time.

### Decision Drivers

1. The repo already contains most of the historical `M4` deliverables, so the plan must avoid duplicate planning.
2. The biggest remaining gap is closure confidence, especially lifecycle/restart verification around the existing review loop.
3. Coverage expansion is the right next product move, but only after policy semantics stop assuming only OFAC SDN and CONS carry differentiated risk meaning.

### Viable Options

#### Option A: `M4` closure only

**Pros**
- Lowest immediate execution risk.
- Tightens the already-landed review stack in [service.ts](/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/cases/service.ts:46), [api-server.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/api-server.test.ts:23), and [case-detail-client.tsx](/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/case-detail-client.tsx:87).
- Produces a clean “implemented vs closed” milestone boundary.

**Cons**
- Does not validate the dormant-source activation path.
- Delays the next product-value expansion even though policy/source scaffolding already exists.

#### Option B: direct `M5.1` first-source activation

**Pros**
- Advances the live screening boundary immediately.
- Exercises policy/source inventory paths already present in [ofac-demo-policy.v1.json](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/config/ofac-demo-policy.v1.json:1), [index.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts:10), and [registry.ts](/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/sanctions/registry.ts:1).

**Cons**
- Unsafe today because risk semantics are still hardcoded around OFAC-specific source IDs in [index.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts:118).
- Makes it harder to isolate whether failures come from existing review closure gaps or new-source semantics.

#### Option C: one runway, two gated sub-slices

**Pros**
- Matches the actual repo maturity.
- Keeps momentum without blending two proofs into one acceptance surface.
- Creates a reusable template for future source activations.

**Cons**
- Needs strict gate definitions.
- Requires the plan to explicitly bound registry/OSINT behavior so `M4-close` does not accidentally sprawl into partial `M6/M7`.

### Rejected / Invalidated Option

Reject broad multi-source activation from the current state. The architecture and roadmap both call for incremental activation, and the current rule model plus absent golden-case harness make a multi-source jump too noisy and too hard to debug ([aml-dd-mvp-implementation-plan-rebased.md](/Users/ashkan.radnia/Desktop/DD/aml-dd-mvp-implementation-plan-rebased.md:242), [index.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts:96)).

## Recommended Path

Adopt **Option C**, but make it explicit that the next runway contains **two gated sub-slices**:

1. **`M4-close`**
   - close the analyst-review loop with stronger lifecycle, restart-safe, and Vitest-based integration verification
   - define the closure boundary as:
     - `identity_variant_preparation`
     - `core_sanctions_screening`
     - `risk_rule_evaluation`
     - `analyst_review`
   - treat `registry_ownership_pass` and `osint_enrichment` as non-blocking adjunct phases for this exit gate unless specifically mocked or isolated in tests ([phases.ts](/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases.ts:21))

2. **`M5.1-activate`**
   - generalize the policy model so newly activated sources have deterministic risk semantics
   - land that semantic change as a new policy version rather than mutating `policy.v1` in place
   - activate exactly one dormant source only after that semantic layer exists
   - choose the first source intentionally:
     - prefer `us-bis-denied` if the goal is the narrowest semantics-first proof
     - prefer `us-trade-csl` if the goal is early overlap/dedup/explainability pressure

**Recommendation:** start with `us-bis-denied` unless product leadership explicitly wants earlier overlap pressure. The architectural reason is that it is the simpler first semantic proof; `us-trade-csl` remains the right first source only if the explicit objective is overlap and dedup pressure.

## Acceptance Criteria

1. `M4-close` is complete only when:
   - a case can run from create/start through `awaiting_analyst` and then through analyst disposition and final analyst review using the current API/service path
   - finding confirm/dismiss and lead verify/dismiss/convert remain end-to-end functional for the bounded closure phases
   - unresolved findings and unresolved leads each block `low` final analyst rating
   - final analyst ratings remain append-only and visible via case events
   - repeated workflow ticks do not create duplicate canonical review artifacts or bypass analyst gating within the bounded closure phases

2. The closure gate is explicit and bounded:
   - `registry_ownership_pass` and `osint_enrichment` are either isolated, mocked, or treated as non-blocking for `M4-close`
   - workflow/API tests clearly prove the closure boundary through `analyst_review`
   - named boundary proof lives in a dedicated worker test file for this gate
   - named repeated-tick/idempotency proof lives in a dedicated worker test file for this gate

3. `M5.1-activate` is complete only when:
   - policy semantics are generalized beyond OFAC-only source IDs without regressing current OFAC behavior
   - that semantic change ships as a new versioned policy record and loader path rather than an in-place mutation of `policy.v1`
   - the current OFAC SDN confirmed-hit path still yields `critical`
   - the current OFAC CONS confirmed-hit path still yields `high`
   - the current OFAC CONS possible-hit / unresolved path still yields `high`
   - any `possible_hit` or `inconclusive` candidate across active sources still yields `high`
   - the selected first source has an explicit expected class/severity and risk-band outcome in versioned policy config
   - a confirmed hit on the newly activated source cannot resolve to `low` and instead resolves according to that policy-owned class/severity outcome
   - a no-hit run across the expanded active source set can still resolve to `low` only when coverage is complete
   - a failed active-source run still resolves to `incomplete`
   - source-class or source-severity mapping lives in the policy layer and is proven by fixture-backed tests
   - the newly activated source is visible in screening scope and review evidence with source-specific explainability

4. First-source activation has golden-case proof for:
   - no-hit across the active source set
   - hit only on the newly activated source
   - overlap/dedup pressure where relevant
   - source failure producing `incomplete`

## Implementation Steps

1. **Codify the `M4-close` boundary**
   - Document the exact closure-phase surface from [phases.ts](/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases.ts:3).
   - Decide whether `registry_ownership_pass` and `osint_enrichment` will be stubbed, mocked, or tolerated as non-blocking for closure tests.
   - Reflect that boundary in this plan and any local execution notes without rewriting milestone status language yet.

2. **Strengthen review-loop verification**
   - Extend [api-server.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/api-server.test.ts:23) to cover lead-heavy review flows, analyst overrides, and repeated tick/idempotency behavior.
   - Extend [case-service.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/web/tests/case-service.test.ts:201) with explicit override and unresolved-lead/finding matrix cases.
   - Do **not** make Playwright part of this gate. Closure proof should rely on the existing Vitest harness: service tests, API lifecycle tests, workflow tests, and worker-phase tests. If true browser coverage is later required, add Playwright as a separate task with its own script and config before relying on it.

3. **Prove restart-safe deterministic behavior**
   - Add worker-level tests around [sanctions-executor.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/src/jobs/sanctions-executor.ts:67) and workflow transition behavior around [phases.ts](/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/phases.ts:78).
   - Add `apps/worker/tests/review-boundary.test.ts` to prove the workflow reaches `analyst_review` with `registry_ownership_pass` and `osint_enrichment` stubbed, mocked, or asserted non-blocking.
   - Add `apps/worker/tests/review-idempotency.test.ts` to prove repeated ticks do not duplicate candidates, findings, source coverage, or rules-authored risk decisions after the bounded closure phases complete.

4. **Generalize source semantics before activation**
   - Refactor [index.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts:96) so risk semantics are driven by versioned policy-owned source classification or severity mapping rather than hardcoded `ofac-sdn` / `ofac-cons` assumptions.
   - Add explicit multi-version loader support instead of rejecting any non-default version, and seed both the default baseline record and the new activation-ready version ([index.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts:31), [seed.ts](/Users/ashkan.radnia/Desktop/DD/packages/db/src/seed.ts:8)).
   - Keep source metadata and registry inventory informative only; do not introduce a second hidden runtime lookup table for decision semantics.
   - Keep deterministic ownership in policy/rules, not in agent outputs.
   - Add `packages/policy/tests/source-activation-policy.test.ts` to prove current OFAC semantics plus the selected newly activated source class/severity behavior.

5. **Activate exactly one dormant source**
   - Create a new versioned policy config for the activation slice and wire it through loader + seed support instead of editing [ofac-demo-policy.v1.json](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/config/ofac-demo-policy.v1.json:1) in place.
   - Update [index.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts:59), [seed.ts](/Users/ashkan.radnia/Desktop/DD/packages/db/src/seed.ts:8), and [registry.ts](/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/sanctions/registry.ts:41) to promote the selected source from dormant to active under the new policy version.
   - Update [api-server.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/api-server.test.ts:23) so API/review-surface assertions reflect the expanded active-source set, including policy version, source snapshot expectations, and source coverage counts.
   - Verify [sanctions-executor.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/src/jobs/sanctions-executor.ts:133) produces correct coverage, candidate, and finding behavior for the new source.

6. **Create the initial golden-case harness for source activation**
   - Add fixture-backed cases for no-hit, source-specific hit, overlap/dedup, and incomplete-on-failure.
   - Keep this harness intentionally scoped to sanctions activation, not ownership/reporting.

7. **Update execution docs after landing**
   - Move roadmap wording updates into this follow-up deliverable, not the gate itself.
   - Revise [aml-dd-mvp-implementation-plan-rebased.md](/Users/ashkan.radnia/Desktop/DD/aml-dd-mvp-implementation-plan-rebased.md:27) to describe the repo accurately.
   - Preserve the long-term architecture intent from [purring-inventing-pine-revised.md](/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md:12) without pretending `M6/M7/M8` have been delivered.

## Risks and Mitigations

- **Risk:** Source activation lands before source-semantics generalization, producing incorrect final-risk behavior.
  **Mitigation:** Make semantics refactoring a hard prerequisite for `M5.1-activate`.

- **Risk:** `M4-close` balloons by implicitly depending on partial registry/OSINT phases.
  **Mitigation:** Define the closure boundary upfront and treat those phases as non-blocking or isolated during closure proof.

- **Risk:** UI appears functional while lifecycle integrity remains brittle under repeated worker ticks.
  **Mitigation:** Add repeated-tick/idempotency coverage at API/worker levels before calling `M4` closed.

- **Risk:** The first source chosen adds more overlap noise than the team can reason about quickly.
  **Mitigation:** Default to `us-bis-denied` for simpler semantics; move to `us-trade-csl` next if overlap pressure is intentionally desired.

## Verification Steps

### Baseline repo proof

```bash
pnpm -r --if-present typecheck
pnpm lint
pnpm build
pnpm test
cd python/ingestion && PYTHONPATH=src python3 -m unittest discover -s tests -p "test_*.py"
```

### `M4-close` proof obligations

Named test files:
- [apps/web/tests/case-service.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/web/tests/case-service.test.ts:19)
- [apps/worker/tests/api-server.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/api-server.test.ts:11)
- [packages/workflow/tests/workflow.test.ts](/Users/ashkan.radnia/Desktop/DD/packages/workflow/tests/workflow.test.ts:9)
- `apps/worker/tests/review-boundary.test.ts`
- `apps/worker/tests/review-idempotency.test.ts`

Proof obligations:
- case lifecycle reaches `awaiting_analyst`
- analyst dispositions and final review persist correctly
- unresolved findings and leads block `low`
- repeated workflow ticks do not duplicate review artifacts or bypass gating
- closure-phase transitions remain deterministic when registry/OSINT are isolated, mocked, or treated as non-blocking

Command:

```bash
pnpm exec vitest run \
  apps/web/tests/case-service.test.ts \
  apps/worker/tests/api-server.test.ts \
  packages/workflow/tests/workflow.test.ts \
  apps/worker/tests/review-boundary.test.ts \
  apps/worker/tests/review-idempotency.test.ts
```

### `M5.1-activate` proof obligations

Named test files:
- [packages/policy/tests/policy.test.ts](/Users/ashkan.radnia/Desktop/DD/packages/policy/tests/policy.test.ts:1)
- `packages/policy/tests/source-activation-policy.test.ts`
- [apps/worker/tests/api-server.test.ts](/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/api-server.test.ts:11)
- `apps/worker/tests/source-activation-golden-cases.test.ts`

Proof obligations:
- the activation slice runs under the new versioned policy record rather than mutating the existing `policy.v1` path
- OFAC SDN confirmed-hit semantics remain `critical`
- OFAC CONS confirmed-hit semantics remain `high`
- OFAC CONS unresolved/possible semantics remain `high`
- any active-source coverage gap still yields `incomplete`
- complete active-source no-hit still yields `low`
- the new source cannot yield `low` on confirmed-hit cases
- no-hit across the expanded active set can yield `low` only with complete coverage
- active-source failure yields `incomplete`
- API/review-surface expectations are updated for the expanded active-source set, including policy version and additional source coverage/snapshot assertions
- screening/review surfaces the new source with source-specific evidence

Command:

```bash
pnpm exec vitest run \
  packages/policy/tests/policy.test.ts \
  packages/policy/tests/source-activation-policy.test.ts \
  apps/worker/tests/api-server.test.ts \
  apps/worker/tests/source-activation-golden-cases.test.ts
```

### Non-Gating Adjunct Regression

Run bounded-agent/runtime regression separately so it does not redefine either gate:

```bash
pnpm exec vitest run apps/worker/tests/agentic-phases.test.ts
```

Purpose:
- preserve coverage for bounded registry discovery and OSINT lead generation
- confirm those adjunct phases still behave as lead-first, non-authoritative helpers
- avoid letting partial `M6/M7` behavior determine whether `M4-close` passed

## ADR

### Decision

Treat the next execution runway as **two gated sub-slices inside one milestone run**: first close the analyst-review loop (`M4-close`), then perform exactly one source activation (`M5.1-activate`) after policy semantics are generalized.

### Drivers

- The repo already implements most of the historical `M4` feature surface.
- Closure-grade proof is still missing.
- The current policy engine is still OFAC-specific in its differentiated risk behavior.
- The next product move should add one new semantic variable at a time.

### Alternatives Considered

- `M4` hardening only: safe, but does not validate the next expansion path.
- Direct `M5.1` activation: faster product motion, but unsafe while semantics remain OFAC-specific.
- Broad multi-source activation: rejected as too noisy and too hard to validate from the current state.

### Why Chosen

This structure matches the repo’s real maturity while preserving deterministic authority. It prevents a false sense of completion from a blended acceptance surface and creates a reusable source-activation pattern for later `M5` work.

### Consequences

- `M4` should stop being described as a blank next milestone and instead be treated as an implemented slice awaiting closure proof.
- `M6` and `M7` should be described as bounded partial runtime behaviors until canonical connectors, fixtures, and milestone acceptance criteria exist.
- The first activation source should be chosen based on the proof objective, not because it is merely dormant and available.

### Follow-ups

- After the first source activation, reassess whether the next best source is `us-trade-csl`, `us-bis-denied`, or an OpenSanctions aggregate.
- Only begin registry/ownership verticalization after the activation pattern is stable and measurable.
- Only begin canonical JSON/reporting after review closure and source activation are both stable.

## Available-Agent-Types Roster

- `explore`: fast repo lookup and file/symbol mapping
- `planner`: sequencing and gate management
- `architect`: boundary and design review
- `critic`: plan-quality and risk challenge
- `executor`: primary implementation lane for tests, policy refactors, and activation changes
- `debugger`: failure isolation if lifecycle or activation regressions appear
- `test-engineer`: test strategy and harness hardening
- `verifier`: completion evidence and gate validation
- `researcher`: optional doc/reference lookup if source semantics need upstream clarification
- `code-reviewer`: final read-only review before execution closeout
- `build-fixer`: targeted help if typecheck/build failures block progress
- `writer`: roadmap/status doc updates after the technical gate passes

## Follow-up Staffing Guidance

### Ralph Path

Use a sequential execution lane with tight gates:

1. `executor` at `high` reasoning for `M4-close` test additions and boundary hardening
2. `test-engineer` at `medium` reasoning to validate the named proof obligations and keep the gate strict
3. `executor` at `high` reasoning for policy semantics refactor and first-source activation
4. `verifier` at `high` reasoning to confirm both gates passed before any roadmap wording updates

Recommended usage:
- finish `M4-close` proof first
- only then start `M5.1-activate`
- only after both technical gates are green should `writer` update roadmap wording

### Team Path

Use conservative parallel lanes with an explicit gate between closure and activation:

1. Lane A: `executor` + `test-engineer`, `high` / `medium`
   - own `apps/web/tests/case-service.test.ts`
   - own `apps/worker/tests/api-server.test.ts`
   - own `apps/worker/tests/review-boundary.test.ts`
   - own `apps/worker/tests/review-idempotency.test.ts`

2. Lane B: `executor`, `high`
   - own `packages/policy/src/index.ts`
   - own `packages/policy/tests/policy.test.ts`
   - own `packages/policy/tests/source-activation-policy.test.ts`
   - do not activate a new source until Lane A proves `M4-close`

3. Lane C: `executor`, `high`
   - prepare source-activation fixtures and golden cases
   - own `apps/worker/tests/source-activation-golden-cases.test.ts`
   - own activation-specific worker assertions
   - merge only after Lane B lands policy semantics

4. Lane D: `verifier`, `high`
   - run the named commands
   - confirm no scope creep into registry connectors, ownership edges, or reporting

5. Optional Lane E: `writer`, `medium`
   - update roadmap wording only after Lane D signs off

## Launch Hints

### Ralph

Use the plan file directly as the execution anchor:

```text
$ralph Execute /Users/ashkan.radnia/Desktop/DD/.omx/plans/aml-dd-mvp-next-execution-runway-consensus.md in order: complete M4-close first, stop and verify, then complete M5.1-activate, stop and verify, then update roadmap wording only if both gates passed.
```

### Team

Use the plan file plus explicit gated staffing:

```text
$team Execute /Users/ashkan.radnia/Desktop/DD/.omx/plans/aml-dd-mvp-next-execution-runway-consensus.md with four lanes: (A) review closure tests, (B) policy semantics refactor, (C) source-activation golden cases, (D) verifier gate. Lane B cannot ship activation until Lane A proves M4-close. Lane C prepares fixtures in parallel but merges only after Lane B lands.
```

Equivalent `omx team` hint:

```text
omx team run /Users/ashkan.radnia/Desktop/DD/.omx/plans/aml-dd-mvp-next-execution-runway-consensus.md
```

## Team Verification Path

Before shutdown, the team should prove all of the following:

1. `M4-close` command passes with the named test files and no duplicate review artifacts under repeated ticks
2. `M5.1-activate` command passes with policy behavior proving both preserved OFAC semantics and correct first-source semantics
3. Golden-case fixtures exist and are part of the activation command, not merely checked in without execution
4. No new scope landed in:
   - registry connectors
   - ownership edges
   - report generation
5. Only after 1-4 are true may roadmap wording updates be merged

After a `team` run, Ralph or a `verifier` lane should do one final pass over the full baseline command bundle before declaring completion.

## Consensus Changelog

- Iteration 1 established the hybrid runway direction instead of re-planning stale `M4` work.
- Architect review split the runway into explicit `M4-close` and `M5.1-activate` gates and flagged OFAC-specific policy semantics as a blocker to source activation.
- Critic review tightened the plan around named tests, exact Vitest commands, and behavior-based rule outcomes.
- Final architect pass clarified that source-risk semantics must be policy-owned and that roadmap wording updates are follow-up work, not part of the technical gate.
