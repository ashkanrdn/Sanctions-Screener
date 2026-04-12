## Task Statement

Produce a `ralplan` consensus execution plan for the next active implementation runway of the AML/DD MVP, grounded in the current rebased roadmap, the architecture/spec, and the repo as it exists today.

## Desired Outcome

- determine the true next milestone sequence from the live codebase
- avoid planning already-completed work as if it were still pending
- keep the available-data-first, deterministic-authority, lead-first agent boundaries intact
- return an execution plan that can hand off cleanly to `ralph` or `team`

## Known Facts / Evidence

- The active roadmap is `/Users/ashkan.radnia/Desktop/DD/aml-dd-mvp-implementation-plan-rebased.md`.
- The architecture/spec baseline is `/Users/ashkan.radnia/Desktop/DD/purring-inventing-pine-revised.md`.
- The historical handoff plan at `/Users/ashkan.radnia/Desktop/DD/.omx/plans/aml-dd-mvp-implementation-plan.md` is superseded for active execution.
- The rebased roadmap still labels `M4` as next, but the repo already includes analyst review UI and service paths:
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/decision-panel.tsx`
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/lead-list.tsx`
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/app/api/cases/[caseId]/analyst-review/route.ts`
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/app/api/cases/[caseId]/findings/[findingId]/disposition/route.ts`
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/app/api/cases/[caseId]/leads/[leadId]/action/route.ts`
- The service layer implements:
  - finding disposition recording
  - lead verify / dismiss / convert flows
  - final analyst rating submission with blocking rules for unresolved findings/leads
  - append-only analyst `CaseEvent`s
  - file: `/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/cases/service.ts`
- Tests already cover key M4/M7-style review behaviors:
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/tests/case-service.test.ts`
  - unresolved findings block low-risk closure
  - unresolved leads block low-risk closure
  - leads can convert into findings, subjects, and source coverage
- Policy/config already models active vs dormant source activation:
  - `/Users/ashkan.radnia/Desktop/DD/packages/policy/src/config/ofac-demo-policy.v1.json`
  - `/Users/ashkan.radnia/Desktop/DD/packages/policy/src/index.ts`
  - `/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/sanctions/registry.ts`
- Worker phases already include bounded registry and OSINT behavior:
  - `/Users/ashkan.radnia/Desktop/DD/apps/worker/src/jobs/sanctions-executor.ts`
  - `/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/agentic-phases.test.ts`
- Current bounded-agent runtime is Gemini/Google-capable with deterministic fallback:
  - `/Users/ashkan.radnia/Desktop/DD/packages/agents/src/runtime.ts`
  - `/Users/ashkan.radnia/Desktop/DD/packages/agents/src/entity-resolver.ts`
  - `/Users/ashkan.radnia/Desktop/DD/packages/agents/src/osint-lead-generator.ts`
- Full registry connectors / reporting artifacts do not appear to exist yet:
  - no files found under `/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/registries`
  - no files found under `/Users/ashkan.radnia/Desktop/DD/packages/reporting`
  - no files found under `/Users/ashkan.radnia/Desktop/DD/fixtures/companies-house`
  - no files found under `/Users/ashkan.radnia/Desktop/DD/fixtures/golden-cases`

## Constraints

- Treat `aml-dd-mvp-implementation-plan-rebased.md` as the current milestone order source of truth unless live repo evidence clearly shows milestone drift.
- Preserve available-data-first scope: live sanctions activation remains explicitly policy-controlled.
- Preserve deterministic authority: agents may propose variants, hypotheses, and leads, but not rule-owned sanctions states or final risk decisions.
- Preserve lead-first expansion: agent discoveries become analyst-reviewed leads before canonical conversion.
- No execution handoff until planning is grounded and consensus-reviewed.

## Unknowns / Open Questions

- Is `M4` complete enough to close formally, or does it still need hardening / end-to-end coverage before the team moves to `M5`?
- Should the next execution slice be `M4` hardening, `M5` first-source activation, or a hybrid closure slice that finishes `M4` gaps and lands `M5.1`?
- What exact verification baseline is missing for registry discovery and OSINT lead-first flows beyond the current unit/service coverage?
- How much of the rebased roadmap should be rewritten to reflect the already-landed analyst and bounded-agent work?

## Likely Codebase Touchpoints

- Review UI:
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/components/cases/*`
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/app/cases/[caseId]/page.tsx`
- Case APIs/service:
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/src/server/cases/service.ts`
  - `/Users/ashkan.radnia/Desktop/DD/apps/worker/src/api-server.ts`
- Workflow/worker phases:
  - `/Users/ashkan.radnia/Desktop/DD/apps/worker/src/jobs/sanctions-executor.ts`
  - `/Users/ashkan.radnia/Desktop/DD/packages/workflow/src/*`
- Policy/source activation:
  - `/Users/ashkan.radnia/Desktop/DD/packages/policy/src/*`
  - `/Users/ashkan.radnia/Desktop/DD/packages/connectors/src/sanctions/*`
- Bounded agents:
  - `/Users/ashkan.radnia/Desktop/DD/packages/agents/src/*`
- Tests:
  - `/Users/ashkan.radnia/Desktop/DD/apps/web/tests/case-service.test.ts`
  - `/Users/ashkan.radnia/Desktop/DD/apps/worker/tests/agentic-phases.test.ts`
  - `/Users/ashkan.radnia/Desktop/DD/packages/workflow/tests/workflow.test.ts`
