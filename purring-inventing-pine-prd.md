# PRD: AML/Sanctions Due Diligence Agentic Platform (MVP)

## Problem Statement

Compliance analysts need to screen people and entities for sanctions, ownership exposure, adverse information, and registry discrepancies across multiple jurisdictions. Today this work is slow, manual, inconsistent, and hard to audit because analysts must search many sources separately, reconcile name variants by hand, and assemble a report from fragmented evidence. This creates operational drag, increases false negatives and false positives, and makes it difficult to explain how a conclusion was reached during internal review or regulatory examination.

The product needs to provide an internal workflow that takes a subject, searches the most relevant free sources, normalizes multilingual names, resolves likely matches, detects conflicts, and produces a structured, source-attributed report with a clear risk conclusion and an audit trail.

## Solution

Build an internal MVP case-processing platform for AML and sanctions due diligence. An analyst submits a case with a subject name, entity type, jurisdiction lens, and optional supporting documents. The system then runs a deterministic name-resolution and matching flow, queries a fixed set of tiered sources, consolidates and deduplicates the results, analyzes ownership and discrepancies, and generates both a machine-readable JSON report and a human-readable narrative report.

The MVP prioritizes:

- Free and official data sources first
- Deterministic match and risk logic over opaque LLM reasoning
- Human review when confidence is ambiguous
- Strong source attribution and auditability
- A modular architecture that can later incorporate paid data providers without redesigning the core flow

## User Stories

1. As a compliance analyst, I want to submit a person or company name with a jurisdiction lens, so that I can start a due diligence case from a single entry point.
2. As a compliance analyst, I want to specify whether the subject is a person, company, or vessel, so that the system can search the right source types and apply the right matching logic.
3. As a compliance analyst, I want to attach supporting documents, so that the system can use additional context to disambiguate the subject.
4. As a compliance analyst, I want to provide optional structured inputs such as address, website, line of business, and associated parties, so that the system can improve retrieval and disambiguation.
5. As a compliance analyst, I want the system to normalize legal suffixes, punctuation, and obvious formatting differences, so that superficial naming differences do not hide a true match.
6. As a compliance analyst, I want the system to preserve original-script names while generating Latin-script variants, so that multilingual matches remain auditable and searchable.
7. As a compliance analyst, I want the system to generate common Arabic, Cyrillic, and Chinese transliterations, so that likely sanctioned aliases are not missed.
8. As a compliance analyst, I want the system to handle uncertain or weak Persian matching conservatively, so that the report does not overstate confidence where transliteration is unreliable.
9. As a compliance analyst, I want the platform to always query the core sanctions and registry sources first, so that every case has a consistent minimum search baseline.
10. As a compliance analyst, I want the platform to search multilingual open-web sources and other approved online channels when warranted, so that adverse or contextual information outside official registries is not missed.
11. As a compliance analyst, I want the platform to query additional sources only when the initial findings justify it, so that runtime and cost stay under control.
12. As a compliance analyst, I want sanctions hits from multiple aggregators and direct lists to be deduplicated into one finding, so that the report is readable and not artificially inflated.
13. As a compliance analyst, I want likely matches to be scored using names plus secondary attributes such as date of birth, nationality, identifiers, address, website, and associated parties, so that confidence is more defensible than raw string similarity alone.
14. As a compliance analyst, I want the system to surface the highest-confidence candidates separately from weak candidates, so that I can focus attention where it matters.
15. As a compliance analyst, I want ambiguous matches to be routed for human review before a final conclusion is issued, so that the system does not silently auto-clear or auto-flag uncertain cases.
16. As a compliance analyst, I want the platform to search corporate registry and ownership sources, so that I can understand who owns or controls the subject.
17. As a compliance analyst, I want the platform to calculate whether sanctioned parties meet the OFAC 50% ownership threshold anywhere in the ownership chain, so that indirect exposure is not missed.
18. As a compliance analyst, I want the platform to identify discrepancies across sources, so that I can quickly investigate conflicting addresses, statuses, dates, or ownership records.
19. As a compliance analyst, I want the platform to show which sources returned no result, so that I understand the coverage gaps behind a risk conclusion.
20. As a compliance analyst, I want every material finding to include its source and retrieval time, so that I can defend the report later.
21. As a compliance analyst, I want the final report to clearly show search scope, sources checked, findings, analysis, material gaps and their impact, and a final risk conclusion, so that I can defend the outcome.
22. As a compliance analyst, I want the platform to produce a machine-readable JSON output, so that downstream systems can consume the results without manual rekeying.
23. As a compliance analyst, I want the platform to produce a human-readable PDF or Word report, so that I can share conclusions internally in a familiar format.
24. As a compliance manager, I want an append-only audit log of each case run, so that internal review can reconstruct what the system did and when.
25. As a compliance manager, I want analysts to see progress while a case is running, so that long-running searches do not look stalled.
26. As a compliance manager, I want case history and review outcomes to be retained under a configurable policy, so that the tool fits regulatory record-keeping needs.
27. As a compliance manager, I want the MVP to run on controlled infrastructure, so that personal data does not leave approved environments.
28. As a compliance manager, I want the system to support a review queue for borderline matches and discrepancies, so that analysts can apply judgment where automation is insufficient.
29. As a compliance manager, I want cases with material conflicting information to be held for admin review before final issuance, so that inconsistent evidence is not silently summarized as settled.
30. As a platform engineer, I want source connectors and matching components to be modular, so that new jurisdictions and paid providers can be added without rewriting orchestration.
31. As a platform engineer, I want the search and resolution logic separated from the report-writing logic, so that narrative generation cannot change the underlying evidence.
32. As a platform engineer, I want ingestion jobs to track source freshness, so that stale data can be detected before it undermines trust in the platform.
33. As a platform engineer, I want API calls to external providers to be rate-limited and failure-tolerant, so that one unstable dependency does not break the full case run.
34. As a legal or privacy reviewer, I want the system to be deployable with synthetic data before live personal data is introduced, so that the DPIA and operational controls can be completed safely.

## Implementation Decisions

- The MVP will be an internal case-processing platform, not a customer-facing product.
- The core workflow is: case intake, deterministic name resolution, tiered source querying, evidence consolidation, deterministic analysis, report generation, and human review for ambiguous cases.
- Case intake will accept optional structured analyst-provided context, including address, website, line of business, and associated parties, and the search and scoring flow should treat these as disambiguation signals rather than mandatory fields.
- The MVP will assume a controlled private deployment model in company-managed infrastructure rather than a public multi-tenant SaaS deployment.
- The MVP will use free and official data sources as the baseline. OpenSanctions integration is treated as an accelerator, not a prerequisite for shipping the first usable version.
- The minimum baseline source set for MVP will include direct sanctions-list ingestion for OFAC SDN and Non-SDN, the US Consolidated Screening List, EU sanctions data plus EUR-Lex monitoring, the UN list, UK sanctions, Canada, Australia, and the World Bank debarment list. Runtime lookup sources will include GLEIF, Companies House, SEC EDGAR, OpenCorporates within free-tier constraints, ICIJ one-time imported graph data, and GDELT.
- The system will use a canonical entity model derived from FollowTheMoney concepts so that sanctions records, companies, people, ownership links, and aliases can be represented consistently across sources.
- Search and matching will be served by a dedicated search/match service backed by a local search index, while ingestion and normalization remain separate batch or scheduled responsibilities.
- The name-resolution module will explicitly separate normalization, transliteration, variant generation, candidate retrieval, and confidence scoring into stable interfaces.
- Arabic, Russian, and Chinese variant generation are in scope for MVP. Persian support will be handled conservatively in MVP by preserving original script, applying basic normalization where possible, and forcing analyst review when confidence cannot be established reliably. A pluggable transliteration provider interface will allow stronger Persian support later without redesign.
- Matching decisions will be deterministic. LLMs may orchestrate tool selection and write narrative summaries, but they will not decide raw entity matches or invent evidence.
- The orchestration pattern for MVP will be a bounded supervisor flow with explicit phases and tiered escalation rules rather than an open-ended swarm of sub-agents. This keeps behavior easier to debug and audit.
- Tier 1 sources will always run. Tier 2 and Tier 3 sources will run only when triggered by confidence thresholds, geography, ownership patterns, litigation risk, or explicit red flags.
- The source strategy will include multilingual open-web search and other approved online channels as conditional evidence-gathering tools when official and registry sources leave meaningful contextual gaps or indicate adverse-information risk.
- A case with a high-confidence match can proceed to report generation automatically. A case with a borderline match will be held in a review queue and marked as awaiting analyst judgment rather than silently concluding low risk.
- A case with material conflicts across critical facts, such as ownership, legal status, sanctions-relevant identifiers, or geographic nexus, must be held for admin review before final issuance even if other signals are high confidence.
- Confidence bands for MVP will be: high confidence at 0.90 and above, analyst review between 0.50 and 0.89, and low confidence below 0.50. These thresholds must be configurable.
- Ownership analysis will calculate direct and indirect ownership and determine whether sanctioned ownership reaches or exceeds 50% anywhere in the chain.
- The analysis layer will consolidate duplicate findings, surface contradictions, compute gaps, and assign a risk classification using explicit rules grounded in the evidence set.
- The report layer will always generate a structured JSON artifact. Human-readable documents will be rendered from the structured findings so that prose remains downstream of the evidence model.
- The final report must explicitly present search scope, sources checked, findings, analysis, material gaps and their impact, and a final risk conclusion in a layout that makes the basis of the outcome easy to defend.
- Long-running searches will execute asynchronously, with status updates exposed to the internal UI. The UI should not assume that a full case finishes within a synchronous request.
- An append-only audit log will record case inputs, tool invocations, source retrieval times, confidence outputs, review decisions, and report generation events.
- Retention will be configurable, with a default policy target of seven years and support for legal hold and jurisdiction-specific override. Final legal retention settings remain subject to compliance approval before production use.
- The architecture should expose the following deep modules with simple interfaces:
  - Case intake and workflow module for creating, tracking, and finalizing due diligence cases
  - Source ingestion framework for per-source fetch, parse, normalize, validate, and freshness tracking
  - Search and resolution module for name normalization, variant generation, candidate retrieval, and confidence scoring
  - Connector gateway for live registry and news APIs with shared rate limiting and failure handling
  - Analysis engine for deduplication, ownership traversal, discrepancy detection, gap analysis, and risk classification
  - Report assembly module for JSON output plus narrative document rendering
  - Review and audit module for analyst queues, human judgments, and append-only audit history
- The MVP should be buildable and testable using synthetic or non-production data before a DPIA is completed for live personal data.

## Testing Decisions

- Good tests will validate externally visible behavior and decision outputs rather than internal implementation details. They should assert what candidates are returned, how confidence bands behave, what findings appear in the report, when a case is escalated to review, and how ownership or discrepancy conclusions are surfaced.
- The source ingestion framework should be tested with fixture-based parser and normalization tests that verify stable extraction from representative official-source payloads.
- The search and resolution module should be tested with multilingual fixtures covering positive matches, false-positive avoidance, alias handling, legal suffix normalization, and low-confidence edge cases.
- The connector gateway should be tested with contract-style tests and mocked rate-limit or transient-failure scenarios to ensure retry, throttling, and graceful degradation behavior.
- The analysis engine should be tested heavily because it contains the highest-value business logic. Tests should cover deduplication across overlapping sources, OFAC 50% ownership threshold calculations, discrepancy detection, gap analysis, and risk classification outputs.
- The report assembly module should be tested by snapshotting normalized JSON outputs and asserting required sections and source attribution in rendered reports without over-coupling to document formatting internals.
- The case workflow and review module should be tested with integration scenarios covering case creation, async progress, review-required branching, analyst decisions, and audit-log persistence.
- Prior art should follow the general pattern of fixture-driven parser tests, contract tests around external services, and end-to-end scenario tests around the full case workflow. Because there is no implementation repository yet, the exact existing test references will need to be chosen once the codebase exists.

## Out of Scope

- Full production coverage for every global sanctions or corporate registry source mentioned in the design research
- Mandatory integration with paid vendors in the MVP
- Fully automated disposition of ambiguous Persian-script matches without human review
- A customer-facing or self-serve external portal
- Fully automated legal or compliance sign-off
- Advanced dark web, leak, and litigation searches as a default path for every case
- Real-time continuous monitoring after the initial MVP case workflow
- A generalized graph analytics platform beyond the ownership and relationship needs of due diligence cases
- Final legal approval of GDPR basis, DPIA completion, or record-retention policy wording

## Further Notes

- This PRD resolves several open design questions by making MVP-scoped assumptions so implementation can be planned. The most important assumption is that the first usable version cannot remain blocked on an OpenSanctions licence or perfect Persian transliteration coverage.
- Before production use with live personal data, the team must complete privacy, retention, and hosting approvals and confirm the legal basis for processing.
- When a GitHub repository is available, this document can be pasted directly into an issue with minimal editing.
