# Agentic AML and Sanctions Due Diligence Platform Architecture Validation

## Data source API availability and operational limits

**OFAC SDN List (US Treasury)**  
OFAC’s current delivery mechanism is the Sanctions List Service (SLS), which provides sanctions list files via direct “exports” URLs (i.e., file-download style endpoints). OFAC explicitly describes a redirect pattern from the legacy downloads host to the new SLS host: `sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/{FILE_NAME.EXTENSION}`, and notes that automated downloaders must include a `User-Agent` request header to avoid 403 errors. citeturn18view1turn18view0  
Bulk download is supported via complete list files (e.g., XML/CSV/ZIP) and schemas (XSD) published on the same host. citeturn18view0turn18view1  
Numeric rate limits are not published on the technical notices or SDN landing pages accessible without JavaScript; design as “download + backoff” rather than “high-QPS query API.” citeturn18view1turn13view3  
The SDN list landing page currently indicates **“Last Updated: 4/3/2026”**. citeturn17search0turn18view1  

**EU Consolidated Sanctions List (EU financial sanctions consolidated list)**  
What is publicly documented and consistently referenced is a **bulk-download model** (not a stable, openly documented query API): the EU Financial Sanctions Database (FSF) publishes consolidated-list exports (commonly called “Financial Sanctions Files”), and official guidance frames it as a **tool** that is “updated whenever necessary.” citeturn1view1turn1view3  
Access details and “robot/crawler token” generation are described in operational documentation (requiring EU Login and tokenized URLs). However, in this environment, the EU-hosted tokenized export URLs intermittently failed to fetch, so a concrete “last updated” timestamp could not be independently revalidated from the live XML itself here (treat this as an integration risk: build monitoring and fallback). citeturn1view1turn42view1  

**UN Security Council Consolidated List**  
The UN provides the consolidated list as **downloadable XML/HTML/PDF**, with stable links from the official Security Council page. citeturn42view0  
The UN page explicitly states the list “was last updated on **30 March 2026**.” citeturn42view0  
No commercial API key/auth pattern is described for download access on the page; treat it as unauthenticated bulk download with polite request pacing. citeturn42view0  

**UK OFSI / UK Sanctions List**  
The UK has transitioned to a single authoritative “UK Sanctions List,” and the prior OFSI consolidated list page is now withdrawn/closed (no longer updated after 28 January 2026). citeturn23view2turn21search2  
The “UK Sanctions List” GOV.UK page shows **“Last updated 31 March 2026.”** citeturn21search2  
Programmatically, the UK model is primarily **bulk file distribution** (multiple formats are referenced from GOV.UK), plus a web search tool; a publicly documented general-purpose query API is not presented on GOV.UK materials accessible here, so plan for ingesting the published bulk files and/or controlled UI automation only where terms permit. citeturn21search2turn23view0  

**US BIS Entity List + Denied Persons List**  
BIS provides the Denied Persons List in a web table that can be **exported as CSV**, and the page shows **“Last updated on March 27, 2026.”** citeturn25view0  
BIS also documents that the Entity List is downloadable “as a .csv file” and positions both lists as included in the (separately maintained) Consolidated Screening List. citeturn25view2turn25view0  
In this environment, the Denied Persons plain-text export URL was retrievable, but the Entity List CSV URL intermittently failed to fetch (likely file-size or host/tooling limitations), so treat BIS Entity List ingestion as needing resilient retries and/or alternate source (e.g., CSL feed) validation. citeturn25view2turn26view0turn26view1  

**OpenCorporates API (corporate registry aggregation)**  
A public REST API exists; authentication is via an API token (API key), and the API can return JSON (default) or XML. citeturn29view1turn29view3  
Documented default limits in the API reference: **200 requests/month and 50 requests/day** for baseline access (limits depend on account type/plan). citeturn29view1  
Commercial self-serve pricing (publicly posted) includes annual/monthly plans with quotas (example tiers shown): Essentials (up to 500 calls/month, 200/day), Starter (2,500/month, 500/day), Basic (5,000/month, 1,000/day). citeturn30view0  
Enterprise terms also include an explicit cap of **5 queries per second** regardless of other usage restrictions. citeturn29view2  
Bulk data delivery is offered via secure delivery (SFTP) with selectable jurisdictions and delivery frequency. citeturn30view0  

**GLEIF LEI Registry API**  
GLEIF operates a public API for searching LEI reference and ownership data (Level 1 “who is who” and Level 2 “who owns whom”), described as based on the “GLEIF Golden Copy.” citeturn31view0  
Rate limiting is documented in the official API documentation (hosted via Postman) as **60 requests per minute per user**. citeturn34search1  
Bulk download is strongly supported: “Golden Copy” files are published **three times daily**, with multiple delta files (8 hours, 24 hours, 7 days, 31 days) to support incremental updates. citeturn33view2  
Coverage gaps for ownership: Level 2 relationship data enables identification of parents **only when the parent has an LEI**, and reporting exceptions include “no parent,” opt-out, or “parents do not have an LEI.” citeturn33view2  

**ICIJ Offshore Leaks Database**  
ICIJ provides bulk data downloads (converted into multiple CSV files and distributed as zip archives) and also provides Neo4j dump files for graph-native use. citeturn35view1  
ICIJ offers a **Reconciliation API** designed for matching user data to Offshore Leaks entities, with a documented service URL and batch size **25**. citeturn35view2turn35view0  
The dataset scope is explicitly time-bounded: records cover “more than 80 years up to **2020**,” which matters for “last updated” assumptions (you’ll need additional sources for post-2020 offshore exposures). citeturn35view0turn35view1  
ICIJ notes that not all ownership data could be extracted systematically due to quality variation in source leaks (a known completeness limitation). citeturn35view3  

**Companies House UK API**  
A public REST API exists. Authentication is primarily **HTTP Basic** with the API key as the username (password ignored/blank). OAuth 2.0 is used for some functionality requiring end-user authorization. citeturn37view0  
Rate limit is explicitly stated: **600 requests per 5-minute period** (429 on exceed; limits reset each window) and Companies House reserves the right to ban apps that bypass limits. citeturn36view0turn36view1  
Bulk download is outside this single API rate-limit framing; Companies House also operates separate bulk products (not fully revalidated here). For your architecture, treat Companies House as two integration modes: (1) REST API with strict throttling; (2) bulk feeds where contract/terms allow. citeturn36view0turn37view2  
Data completeness caveat that is *documented*: client apps must tolerate schema evolution (“handle the order of document members changing… and expect to receive members it has not seen before”), which affects strict ETL contracts. citeturn36view0  

**SEC EDGAR API**  
The SEC publishes developer resources stating that submissions-by-company and extracted XBRL data are available via RESTful APIs on `data.sec.gov`. citeturn38search15turn38search4  
The SEC’s “fair access” policy states a **current max request rate: 10 requests/second** and requests that automated users “download only what you need” and “moderate requests.” citeturn38search4turn38search0  
Bulk download is supported through multiple SEC mechanisms (e.g., index files and archive access), but the key operational constraint for an agentic platform is SEC’s enforced rate control and the practical requirement to include an identifying User-Agent (the SEC reiterates the existence of rate controls and reserves rights to limit to preserve fair access). citeturn38search4turn38search0  
Entity coverage is “EDGAR coverage”: it is comprehensive for SEC filer populations and submissions, but it is not a global corporate registry. The SEC’s own framing is “submissions by company” and extracted filings data. citeturn38search15  

**GDELT API**  
GDELT 2.0 datasets (events and GKG) explicitly include “65 live translated languages” and update **every 15 minutes**. citeturn39view0turn39view1  
The GDELT DOC 2.0 API supports searching across those languages using English queries and describes this as machine translation of monitored coverage. citeturn39view1  
Query-result limits: the DOC 2.0 API documents that ArticleList (and certain image collage modes) defaults to 75 results and can be increased up to **250** via `MAXRECORDS`. citeturn41view0turn39view1  
“Latency” for operational design: your platform should treat GDELT as a near-real-time stream with a 15-minute update cadence at the dataset level, and per-query record limits that require windowing/pagination strategies (e.g., time slicing) to exhaust large result sets. citeturn39view0turn41view0  

## Paid source pricing and access models

This subsection separates “publicly sourced, concrete facts” from “pricing not disclosed,” because several providers primarily sell via enterprise contracts.

**Sayari**  
A commercial API clearly exists (documented) with defined endpoint classes (including search/traversal/UBO) and published tiered rate limits: standard endpoints at **200 requests per minute** (1-minute block on exceed) and advanced endpoints at **15 requests per 10 seconds** (10-second block on exceed). citeturn44view0  
Authentication is via **JWT**, per Sayari’s own documentation. citeturn44view1  
Access model is not fully self-serve in the docs: Sayari states you need credentials and should contact an account manager / request access form. citeturn44view1  
Pricing: not published in Sayari’s API documentation; treat minimum contract/pricing as “contact sales / procurement channels.” Public procurement listings exist in some jurisdictions but do not reliably translate to your commercial scenario. citeturn43search4turn43search8  

**Kharon**  
Kharon markets an API for integrating Kharon data and analytics into compliance workflows, and positions it around “Dynamic Exposure Scores.” citeturn43search1  
No public rate-limit/auth/pricing schedule was found in the sources retrieved here; treat it as enterprise sales-led contracting (minimums and trials typically negotiated). citeturn43search1turn43search5  

**ComplyAdvantage**  
Unlike many enterprise AML vendors, ComplyAdvantage publishes self-serve starting price points: Starter plans “from **$99/month** (billed annually)” with monitored-entity tiers; enterprise is “Talk to Sales.” citeturn44view3  
ComplyAdvantage states the platform provides “full API coverage” for integration and that users can “test configurations and thresholds in a sandbox before live use.” citeturn44view4  
Practical implication: ComplyAdvantage is comparatively amenable to early-stage evaluation because an entry plan and sandbox messaging are publicly advertised, but pricing for high-throughput screening, payments screening, and larger footprints still likely requires sales. citeturn44view3turn44view4  

**WireScreen**  
WireScreen positions itself as OSINT focused on Chinese corporations, mapping entity structures and relationships; public sources here establish the focus and “graph/relationship mapping” narrative. citeturn43search3turn43search7  
Public pricing and a developer/API portal were not found in the sources retrieved here; treat it as sales-led licensing (especially for datasets and relationship graphs). citeturn43search3turn43search7  

**SPARK-Interfax**  
SPARK-Interfax’s public marketing frames it as a Russia / former Soviet Union risk and business intelligence platform. citeturn45search5  
A clear, authoritative public statement about “API availability for non‑Russian customers” was not located in sources retrieved here. Because of sanctions/export-control sensitivities, treat this as an explicit due diligence item: you’ll likely need written confirmation from Interfax regarding territories served, API access, and compliance constraints. citeturn45search5turn45search1  
Public pricing is not posted on Interfax’s own site in the material retrieved here; some broker/marketplace profiles suggest typical licensing models and “free samples,” but those are not contractual commitments. citeturn45search1turn45search5  

**Refinitiv World-Check (World-Check One API)**  
A formal developer portal entry exists for the World-Check One API: it is a REST/JSON workflow-based API over HTTPS and is explicitly described as requiring subscription. citeturn45search2turn45search3  
An LSEG fact sheet describes an API developer portal with documentation and developer forum support during testing/implementation. citeturn45search18  
Pricing/minimum contract is not published in the sources retrieved here; treat as enterprise contract with onboarding, testing, and potentially implementation fees depending on the partner arrangement. citeturn45search2turn45search18  

**Bureau van Dijk / Orbis**  
Moody’s positions Orbis as global company reference data (primarily a product capability statement in the sources retrieved here). citeturn45search4  
A public, official “Orbis API pricing” page was not found here. A public Postman workspace exists describing “Orbis REST documentation,” but that is not sufficient to conclude general public API availability without validation against Moody’s official access controls and terms. citeturn45search24turn45search4  
Treat as contract-based data licensing; confirm API/feeds, redistribution constraints, and permissible AML use cases in writing during procurement. citeturn45search4turn45search24  

## Name resolution and transliteration for sanctions screening

**What government sanctions search tools actually do today (useful as baseline requirements)**  
OFAC has explicitly documented the algorithms behind its sanctions search: it uses **Jaro‑Winkler** (string difference) and **Soundex** (phonetic), including both “whole-string” comparison and splitting a name into parts. citeturn46search3  
The UK Sanctions List search tool documents fuzzy matching behavior for misspellings/transliterations: fuzzy search is off by default; when enabled, it allows up to **1 character difference** for 3–4 character terms and up to **2 characters difference** for 5+ character terms. citeturn23view0  
These two references strongly suggest an implementation baseline for your platform: you need (a) edit-distance-like fuzzy string matching, (b) at least one phonetic channel, and (c) tuning/threshold controls and explainability of why a match hit. citeturn46search3turn23view0  

**Arabic transliteration**  
CAMeL Tools provides programmatic transliteration utilities (e.g., a Transliterator using configurable CharMapper schemes) and a CLI tool (`camel_transliterate`) that supports multiple built-in transliteration schemes. citeturn46search2turn46search6  
For “standard form” grounding, a CAMeL Lab romanization system explicitly references adherence to the **ALA‑LC Arabic Romanization Table** (useful as a deterministic standard for one of your canonicalization passes). citeturn46search21  
Practical architecture recommendation (non-factual): store original Arabic script when present, generate multiple romanizations (at least one deterministic standard like ALA‑LC plus one pragmatic/commonly-used transliteration style), then match across (original, romanizations, known aliases) using the same fuzzy + phonetic stack you use elsewhere.

**Persian/Farsi variants and mixed-script fields**  
The UN consolidated list explicitly supports “Name (original script)” including Farsi/Dari and explains that name fields are designed to accommodate diverse naming conventions (four separate name fields, plus original-script name). citeturn42view0  
Practical architecture recommendation (non-factual): treat Persian variants as a “multi-alias + multi-script” problem first (normalize script, normalize whitespace, normalize Arabic/Persian character variants) before you treat it as a purely phonetic problem.

**Russian and Chinese handling**  
Concrete, sourced details on BGN/PCGN vs. other transliteration standards and pinyin/traditional-vs-simplified edge cases were not revalidated in the sources retrieved in this run. For an AML system, the safest engineering assumption is that sanctions sources will contain: (a) multiple Latin spellings, (b) original-script names in some lists, and (c) aliases that may be higher value than trying to “guess” a single canonical transliteration. The UN and UK tool documentation support building around multi-name fields and fuzzy matching for transliterations. citeturn42view0turn23view0  

**Do modern platforms use fuzzy/phonetic/LLM-based matching? What works best?**  
Government tooling provides strong evidence that combining fuzzy string similarity and phonetic matching is mainstream today (OFAC: Jaro‑Winkler + Soundex). citeturn46search3  
Research evidence suggests LLMs are being actively evaluated against classic fuzzy methods specifically for sanctions screening: a Federal Reserve working paper compared LLMs/SLMs to fuzzy matching methods including Levenshtein and Jaro‑Winkler (and token-based variants). citeturn46search30  
Engineering implication: for production AML matching, a robust pattern is still (1) deterministic normalization, (2) candidate generation via fuzzy/phonetic search, (3) re-ranking with richer features (DOB, nationality, identifiers, addresses), and (4) transparent scoring and audit logs. The UK tool’s explicit ranking and match-type separation (exact/partial/fuzzy) shows how regulators can be given explainable match mechanics. citeturn23view0turn46search3  

**Open-source sanctions matching building blocks**  
FollowTheMoney provides a schema system used in anti-corruption/AML contexts (including a Sanction schema) and separately documents that entity matching is fundamentally trade-off-driven and not “one universal method.” citeturn46search1turn46search5  
OpenSanctions’ codebase explicitly builds on FollowTheMoney and includes components for data cleaning, deduplication, and an API service for entity matching/searching (yente). citeturn48view0turn48view1  

## OpenSanctions project assessment

**What it aggregates and what it covers**  
OpenSanctions describes itself (in its primary codebase README) as aggregating “sanctions data, politically exposed persons, and related entities,” including parsing raw sources, cleaning/standardization, deduplication, and export. citeturn48view0  
The same README ties the data model to FollowTheMoney (schema for crawlers; optional simplified CSV outputs). citeturn48view0  

**API and bulk access**  
OpenSanctions provides an API (yente) and also offers bulk data access; a public OpenSanctions communication describes a usage-based API pricing model (pay-per-use) and distinguishes it from a bulk data subscription. citeturn48view2turn48view0  

**Update frequency and “how current”**  
A single global “update frequency” is not confirmed in the sources retrieved here. Operationally, the project is a crawler + ETL pipeline with a strong emphasis on data cleaning/error handling, which implies updates are driven by source refresh cadence and crawler scheduling rather than a single universal SLA. citeturn48view1turn48view0  
If you need a contractual freshness SLA for production AML, validate per dataset/source during procurement (especially for fast-changing regimes). Evidence you should request: per-source poll interval, maximum lag, and change detection behavior.

**PEP coverage**  
OpenSanctions’ dataset description (public communication) explicitly includes politically exposed persons alongside sanctions and other high-risk entities. citeturn48view2turn48view0  

**Data model / schema**  
OpenSanctions uses the FollowTheMoney framework for schema, and its internal repo documentation describes a structured crawler architecture (“zavod”) and associated libraries (including nomenklatura for statement storage with lineage and integration of multi-source entity data). citeturn48view0turn48view1  

**Production readiness for commercial AML use**  
Two sourced constraints matter for commercial deployment decisions:  
1) **Licensing**: the OpenSanctions repository states the code is MIT-licensed, but content/data adheres to **CC 4.0 Attribution‑NonCommercial** (which is not compatible with many commercial AML product redistributions without a separate commercial license). citeturn48view0  
2) **API evolution**: yente release notes indicate some API endpoints are explicitly “beta” and “subject to change” until a stable production-ready release is announced. citeturn47search32  
If your platform is commercial, treat OpenSanctions as (a) an excellent ETL baseline and schema strategy, but (b) a dataset that requires a commercial licensing path and ideally written commitments on API stability/versioning if you depend on their hosted API.

**Licensing terms for commercial use**  
The OpenSanctions README states: code under MIT; data/content under CC BY‑NC 4.0 (noncommercial). citeturn48view0  
A public OpenSanctions announcement also references a paid bulk data tier (example: “EUR 595 per month” in 2022 communication) and a paid API model. Treat this as directional, not necessarily current list pricing; verify current pricing directly with OpenSanctions sales/docs during procurement. citeturn48view2  

## Legal and compliance considerations for data access

This section is not legal advice; it is an architecture-oriented summary of constraints that are explicitly documented by regulators and data providers.

**Deep web / dark web aggregators (IntelX; DarkOwl)**  
IntelX’s public Terms of Service explicitly prohibit “commercial use beyond trial purposes with a free license” and frame unauthorized access penalties, which implies that “commercial AML use” should be contract-covered (paid subscription) and aligned to the terms of the license and any applicable laws. citeturn49search3  
IntelX also advertises “API access” bundled with subscription and describes export functionality (e.g., exporting leaked accounts results to CSV). citeturn49search11  
DarkOwl-specific “what is legal in EU/US” and “what percentage of dark web do they claim to cover” could not be revalidated in the sourced material retrieved in this run; for your due diligence, require (1) a data provenance statement, (2) lawful collection representations, (3) jurisdictional processing terms (US/EU), and (4) DPIA-supporting documentation if you are an obliged entity in the EU/UK.

**GDPR / UK GDPR implications for AML**  
The entity["organization","European Data Protection Board","eu data protection authority"] has emphasized the need for a **clear legal basis**, purpose specification, and limits for personal data processing in AML contexts (in response to the EU AML action plan). citeturn49search0  
In the UK context, the entity["organization","Information Commissioner's Office","uk privacy regulator"] explains that “legal obligation” is the lawful basis when you are obliged to process personal data to comply with the law, consistent with Article 6(3) requirements. citeturn49search1  
Practical implication for your platform: AML screening datasets often include sensitive identifiers (DOB, nationality, passport numbers) and sometimes allegations/criminal linkage. You will typically need: (a) defined lawful basis (legal obligation for regulated firms, or legitimate interest for some contexts), (b) retention policies tied to AML regulatory requirements and purpose limitation, and (c) auditability of screening decisions and dataset versions used at the time of decision.

**Restrictions on scraping government registries and sanctions lists at scale**  
SEC EDGAR explicitly enforces a “fair access” maximum request rate of **10 requests/second** and reserves the right to limit request rates; build ingestion with throttling, caching, and incremental indexing rather than uncontrolled scraping. citeturn38search4turn38search0  
OFAC’s current sanctions list host requires a `User-Agent` header for automated processes and provides file-based exports; build compliant downloaders with explicit headers and retry/backoff. citeturn18view1  
Companies House enforces **600 requests per 5 minutes** and explicitly reserves the right to ban applications that bypass rate limits; your crawler must hard-cap and distribute load (and consider bulk products where appropriate). citeturn36view0turn36view1  

**What legal framework commercial compliance platforms use to justify collection**  
A single, universal published framework for all vendors was not identified in this run. However, the regulatory signals above point to the typical structure: AML processing must have a clear legal basis and defined limits (EU/UK guidance), and in the US context AML customer due diligence requirements are defined under FinCEN’s rules amending the Bank Secrecy Act. citeturn49search0turn49search2  
FinCEN describes the CDD rule as clarifying and strengthening customer due diligence requirements for covered financial institutions (banks, mutual funds, brokers/dealers, etc.). citeturn49search2turn49search6  

## Production architecture patterns for AML screening systems

**Entity resolution pipelines: what is concretely observable from vendor + government interfaces**  
Sayari’s published API surface strongly implies a graph-centric workflow with distinct phases: entity “resolution,” entity retrieval/summaries, search, traversal, and UBO-related endpoints—suggesting a pipeline of (1) canonicalization/resolution, (2) graph expansion, (3) downstream/UBO computation, and (4) alerting/notification. citeturn44view0turn44view1  
The UK Sanctions List search tool documents explicit result types (exact/partial/fuzzy) and ranking behavior; this is a concrete blueprint for explainability requirements in name matching at scale. citeturn23view0  

**Graph database technologies for ownership chain analysis**  
A concrete, real-world reference: ICIJ explicitly states the Offshore Leaks Database is powered by Neo4j and provides Neo4j dump exports. citeturn35view1turn35view0  
Even if you choose a different graph store, this is strong evidence that graph-native modeling is operationally viable for beneficial ownership and relationship networks.

**Confidence scoring in sanctions matching systems**  
OFAC documents algorithmic matching components (Jaro‑Winkler and Soundex) used to find possible matches. citeturn46search3  
The UK search tool provides a simple, auditable fuzzy-threshold policy (0–2 character differences based on token length) plus explicit ranking rules. citeturn23view0  
Published, regulator-grade “one standard methodology” from supranationals was not validated in this run; in practice, your scoring system should be (a) deterministic and reproducible, (b) tunable per customer risk appetite, and (c) explainable in audit logs with “why matched” evidence (token match type, distance, phonetic hit, secondary identifier alignment).

**Handling “same name, different person” false positives at scale**  
The UN consolidated list documentation underscores the breadth of identifying fields (multiple name parts, original script, DOB/POB, nationality, IDs, addresses) and explicitly flags that information may be missing (“na”). citeturn42view0  
This supports a production pattern: treat name match as candidate generation, but require secondary fields (DOB, nationality, IDs, address) to reach a “high confidence” disposition when those fields exist, and track missingness as a risk factor rather than forcing a binary.

**Are LLMs used for AML entity resolution?**  
A Federal Reserve working paper directly evaluates whether LLMs can improve sanctions screening performance compared to fuzzy matching baselines (Levenshtein, Jaro‑Winkler, token-set methods). This is strong evidence of rapid movement from experimentation toward operational consideration. citeturn46search30  
In absence of broader, sourced disclosures of specific vendors’ production LLM stacks in this run, treat LLMs as best positioned for: (a) feature extraction from unstructured adverse media, (b) alias/context enrichment, and (c) analyst-assist explanations—while keeping the core match engine deterministic and auditable.

## Deep web, Telegram, and court data sources

**Telegram structured data availability and aggregators**  
Concrete, sourced statements about “commercial aggregators indexing Telegram for AML/compliance” were not retrieved in this run. If Telegram-derived intelligence is a core requirement, treat it as a separate procurement and legal review track because it intersects terms of service, privacy, and potentially monitoring laws depending on jurisdiction.

**IntelX: what it provides, API, pricing**  
IntelX states its subscription includes **API access** and offers data export features such as exporting leaked accounts results as CSV. citeturn49search11  
IntelX’s Terms of Service explicitly restrict commercial use under free/trial licensing, reinforcing that commercial AML usage should be under a paid plan consistent with the ToS. citeturn49search3  
A separate IntelX-branded pricing page (IntelX360) publishes monthly tiers (e.g., SMB, Enterprise) for cybersecurity packages; treat this as indicative for some product lines but validate whether it applies to your intended IntelX dataset/API scope. citeturn49search7  

**DarkOwl**  
DarkOwl API/pricing/coverage claims were not revalidated in the sources retrieved for this run. Given the importance of defensible sourcing in AML, you should require DarkOwl (or any equivalent) to provide: collection methods summary, legal basis representations for EU/US, API documentation, and a coverage methodology that is specific enough to evaluate (rather than marketing percentages).

**Court record aggregation beyond the US**  
No sufficiently authoritative, current sources about pan-jurisdiction open-source court record aggregation or “public court record APIs outside the US (EU, UK, UAE)” were retrieved in this run. Treat court-data integration as highly jurisdiction-specific; for non-US, availability often depends on national judiciary systems, access controls, and licensing/fees, and frequently does not resemble a uniform REST API model.