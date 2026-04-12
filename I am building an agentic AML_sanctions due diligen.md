<img src="https://r2cdn.perplexity.ai/pplx-full-logo-primary-dark%402x.png" style="height:64px;margin-right:32px"/>

# I am building an agentic AML/sanctions due diligence platform. I need to validate

the following architecture assumptions with concrete, current facts. Please research
each section thoroughly.

---

## 1. DATA SOURCE API AVAILABILITY \& LIMITS

For each source, find: Does a public/commercial API exist? What are rate limits?
Authentication method? Bulk download available? Last updated?

Sources to research:

- OFAC SDN List (US Treasury) — API vs XML download
- EU Consolidated Sanctions List — API availability
- UN Security Council Consolidated List — API or download?
- UK OFSI Sanctions List — API availability
- US BIS Entity List + Denied Persons List — API vs CSV
- OpenCorporates API — free tier limits, paid tier pricing
- GLEIF LEI Registry API — rate limits, coverage gaps
- ICIJ Offshore Leaks Database — API or download only?
- Companies House UK API — rate limits, data completeness
- SEC EDGAR API — rate limits, entity coverage
- GDELT API — query limits, language coverage, latency

---

## 2. PAID SOURCE PRICING \& ACCESS MODEL

For each, find: Is there a self-serve API? Minimum contract? Approximate pricing tier?
Trial/sandbox available?

- Sayari (sayari.com) — API, pricing, trial
- Kharon (kharon.com) — API, pricing, minimum contract
- ComplyAdvantage — API, pricing, sandbox
- Wirescreen — API, pricing, China corporate data coverage
- SPARK-Interfax — API availability for non-Russian customers
- Refinitiv World-Check — API, pricing, minimum contract
- Bureau van Dijk / Orbis — API, pricing

---

## 3. NAME RESOLUTION \& TRANSLITERATION

Research current best approaches for:

- Arabic name transliteration (how many standard forms exist, which libraries handle
this: ArabicTranslit, camel-tools, etc.)
- Persian/Farsi name variants in sanctions lists (OFAC conventions)
- Russian name transliteration (BGN/PCGN standard vs others, gendered suffixes in
legal contexts)
- Chinese name handling (pinyin variants, traditional vs simplified, surname ordering)
- Do commercial AML platforms use fuzzy matching (Levenshtein, Jaro-Winkler) or
phonetic matching (Soundex, Metaphone) or LLM-based entity resolution? What works
best for names?
- Are there open-source libraries specifically built for sanctions name matching
(e.g., followthemoney, opensanctions)?

---

## 4. OPENSANCTIONS PROJECT

Research the OpenSanctions project (opensanctions.org):

- What does it aggregate? Which lists does it cover?
- Is there a free API or bulk download?
- How current is the data (update frequency)?
- Does it cover PEPs (politically exposed persons)?
- What is the data model / schema?
- Is it production-ready for commercial AML use, or research-only?
- What are the licensing terms for commercial use?

---

## 5. LEGAL \& COMPLIANCE CONSIDERATIONS FOR DATA ACCESS

Research:

- Is it legal to programmatically access deep web / dark web data via aggregators
(IntelX, DarkOwl) for commercial AML purposes in the EU and US?
- GDPR implications of storing and processing personal data from public registries
for AML purposes (legal basis, retention limits)
- Are there restrictions on scraping government registries (Companies House, EDGAR,
OFAC) at scale?
- What legal framework do commercial compliance platforms (Refinitiv, ComplyAdvantage)
use to justify their data collection?

---

## 6. ARCHITECTURE PATTERNS IN PRODUCTION AML SYSTEMS

Research:

- How do platforms like Sayari, Kharon, or ComplyAdvantage structure their entity
resolution pipelines?
- What graph database technologies are typically used for ownership chain analysis
in AML (Neo4j? TigerGraph? Neptune?)
- What is the standard approach for confidence scoring in sanctions matching systems?
Is there a published methodology from FATF, FinCEN, or commercial vendors?
- How do production systems handle the "same name, different person" false positive
problem at scale?
- What LLMs or NLP models are currently used in production AML entity resolution
(if any)?

---

## 7. DEEP WEB \& TELEGRAM SOURCES

Research:

- What structured data is available via Telegram for entity research? Are there
commercial aggregators that index Telegram channels for AML/compliance purposes?
- What does IntelX actually provide — what categories of deep/dark web data,
what API, what pricing?
- DarkOwl — API, pricing, what percentage of dark web do they claim to cover?
- Are there any open-source tools that aggregate court records across jurisdictions
(beyond CourtListener for US federal courts)?
- What public court record APIs exist outside the US (EU, UK, UAE)?

---

Please provide specific, sourced answers for each section. Flag anything where
information is unavailable or uncertain. Note where pricing is not publicly
disclosed and alternative discovery methods (e.g., contact sales).

Here’s a structured validation of your assumptions across all sections. Each sentence with external facts is sourced.

***

## 1. Data source API availability \& limits

### Core sanctions/watchlist data

- **OFAC SDN (US Treasury)**
    - Official delivery is bulk: XML, CSV, fixed‑field text plus “advanced” XML with a published schema; no first‑party JSON/REST search API.[^1][^2]
    - Files are static HTTPS downloads (no auth, effectively no per‑user rate limit beyond general site protection).[^2][^1]
    - Update cadence: OFAC pushes SDN changes several times per week; measurements of list activity show about 3–4 updates/week in 2025.[^3]
    - Search APIs are via third parties (e.g., OFAC‑API.com, EasyOFAC) using API keys and vendor‑specific quotas, not Treasury.[^4][^5]
- **EU Consolidated Sanctions List (FSF)**
    - Officially distributed as EU Financial Sanctions Files: XML plus CSV/JSON derivatives.[^6][^7]
    - Bulk downloads, updated daily, no per‑record API from the sanctions team itself; EU API Store advertises an “open data API” wrapper that requires registration but does not document strict QPS limits publicly.[^8][^7]
- **UN Security Council Consolidated List**
    - Provided in XML, PDF, and HTML at the UN site; no UN‑hosted JSON/REST API.[^9]
    - Third parties (e.g., OpenSanctions) mirror the XML and expose REST and CSV/JSON downloads updated daily.[^10][^11]
- **UK sanctions (OFSI / UKSL)**
    - UK is moving to a single UK Sanctions List (UKSL) from January 2026; the OFSI Consolidated List is being retired.[^12][^13]
    - Official distribution is via downloadable CSV/ODS/XML‑like formats, not a documented JSON search API.[^13]
    - OpenSanctions and others provide an API and daily CSV/JSON exports for the UK FCDO sanctions dataset.[^14][^15]
- **US BIS Entity List \& Denied Persons List**
    - BIS publishes Denied Persons List (DPL) and Unverified List via text/CSV downloads on its site; the Entity List is part of the EAR (Supplement No. 4) with HTML/PDF plus various CSV repackagings.[^16][^17][^18][^19]
    - No dedicated BIS JSON API; instead, the US Consolidated Screening List (CSL) API (Commerce/ITA) exposes a JSON feed covering BIS Denied Persons, Entity List, UVL, MEU plus other US lists.[^20][^18]
    - CSC/ITA docs don’t publish numeric rate limits; practically you should design for moderate QPS and handle 429s.[^20]


### Corporate, registry \& LEI data

- **OpenCorporates**
    - REST API, API‑key authentication via query parameter or HTTP Basic; self‑serve subscription plans for API access.[^21]
    - Docs and third‑party reviews describe a free tier with small monthly quotas (≈200 requests/month with daily caps), then paid plans (“Essentials”, “Starter”, enterprise) with larger quotas and SFTP/bulk options.[^22][^21]
    - Rate‑limit behaviour: 403/429 when exceeding plan limits; monitoring via an `/account_status` endpoint is recommended.[^23]
- **GLEIF LEI**
    - Bulk data: Concatenated and “Golden Copy” LEI files updated up to ten times daily; downloadable CSV/XML with no request‑level rate limit.[^24][^25]
    - API: GLEIF’s search API is publicly available; integration guidance cites 60 requests/minute per user, with batching up to 50 LEIs per request to avoid throttling.[^26]
    - Coverage lag: Golden Copy and concatenated files are near‑real‑time, but daily concatenation and search indexing mean a new LEI may take up to ~24–27 hours to appear in the public search interface.[^25][^24]
- **ICIJ Offshore Leaks**
    - No hosted query API; ICIJ publishes bulk CSV packages and Neo4j dump files for local use.[^27][^28]
    - Official GitHub guidance shows how to import the data into Neo4j and then (optionally) expose your own GraphQL or other APIs; any API layer is self‑hosted.[^28][^27]
- **Companies House (UK)**
    - Public REST API (JSON) using HTTP Basic Auth with an API key as username and blank password; `Authorization: Basic <base64(key:)>`.[^29][^30]
    - Rate limits: 600 requests/5 minutes per key by default; can be increased to 1,200/5 minutes on request. Exceeding returns 429.[^31][^32]
    - Data completeness: exposes the statutory register, but depth/quality of historical officer data and dissolved entities depends on filing era.
- **SEC EDGAR**
    - `data.sec.gov` APIs (e.g., Company Facts, submissions) are unauthenticated but require a descriptive `User-Agent` and obey a hard limit of 10 requests/second/IP; 429s and possible IP blocks above that.[^33][^34]
    - Bulk ZIPs remain the preferred access pattern for large universes; per‑issuer API calls are for incremental or interactive workloads.[^34][^33]
- **GDELT**
    - DOC and Context 2.0 APIs: global news search with parameters like `TIMESPAN` and `MAXRECORDS` (up to 250 results per request in DOC and ~200 in Context).[^35][^36][^37]
    - Rate limiting: GDELT explicitly rate‑limits DOC/Context APIs to protect its ElasticSearch clusters; recent posts recommend switching to Web‑NGrams or bulk CSV for high‑volume use and note that users hitting limits see guidance to slow down (e.g., “one request every 5 seconds”).[^38][^39]

***

## 2. Paid source pricing \& access

### Sayari

- Access: Sayari Graph provides a REST API and SDKs (Go, Python) that authenticate via `CLIENT_ID` and `CLIENT_SECRET` to obtain bearer tokens; credentials are issued via sales/onboarding, not self‑serve signup.[^40][^41][^42]
- Pricing: G‑Cloud listing shows about £18,963 per licence per year with a free 1–2 month trial of the analyst UI; it notes a free trial but not a free permanent tier.[^43]
- Model: Enterprise pricing and contracts; no public per‑call API pricing—prospects must contact Sayari for a quote.[^44][^45][^43]


### Kharon

- Access: Sells data and analytics products (ClearView, GraphCast, 50‑Plus datasets) rather than an openly documented API; data is delivered as feeds/files and integrated into client systems.[^46][^47][^48][^49]
- Pricing: No self‑serve API or public pricing; all materials point to demos/contact‑sales. Expect enterprise contracts and custom quotes; minimums are not disclosed.[^47][^46]


### ComplyAdvantage

- Access: “API‑first” Mesh platform with detailed developer docs—OAuth‑style credentials (org, API user email, password) to obtain access tokens; separate sandbox and production accounts recommended.[^50][^51]
- Pricing: Public “Starter Plan” from about \$99/month (billed annually) for monitoring up to 2,000 entities, including sanctions, watchlists, PEPs, adverse media, and ongoing monitoring.[^52]
- Model: Self‑serve lower tier plus custom enterprise contracts with “unlimited usage” and premium support; LLM‑enabled Mesh features are part of the platform rather than priced per call.[^53][^52]


### WireScreen

- Access: Focused on Chinese company OSINT (≈4m companies, 25m people) with an “intuitive web platform” and a “flexible API” for integrating ownership and relationship data.[^54][^55]
- Pricing: No public pricing or API tier descriptions; access is via demos and enterprise deals.[^55]


### SPARK‑Interfax

- Access: Enterprise system for Russian/CIS corporate data with integrations into CRMs and low‑code platforms (e.g., ELMA365); handles hundreds of millions of queries annually.[^56][^57]
- Pricing/API model: No public self‑serve API description or pricing; agreements are negotiated, often via local partners; non‑Russian users typically enter via enterprise licensing.


### Refinitiv / LSEG World‑Check

- Access: World‑Check One exposes a REST/JSON API (Swagger) with HMAC‑signed requests using an API key/secret, documented in the LSEG developer portal.[^58][^59]
- Pricing: LSEG in general sells platform licences and data entitlements rather than per‑call APIs; independent pricing intel shows typical platform costs of \$1,500–3,000 per user/month plus \$500–2,000+ per user/month for data packages and fees for real‑time feeds.[^60]
- Model: Multi‑year enterprise contracts with minimum seat counts; World‑Check API access is bundled into those deals. No public list prices or self‑serve checkout.


### Bureau van Dijk / Moody’s Orbis

- Access: Orbis exposes data via APIs (Companies, Contacts, Ownership Explorer, etc.) and is integrated into third‑party platforms like Reltio via enrichment connectors; documentation confirms API and sandbox/test environments.[^61][^62][^63]
- Pricing: Review sites state no free version or trial and no public pricing; Orbis is sold via negotiated contracts, often with limits on concurrency (1–10 seats) and potentially separate pricing for high‑volume API usage.[^64][^61]

***

## 3. Name resolution \& transliteration

### Arabic

- Standards: ISO 233 and ISO 233‑2 define detailed romanisation schemes for Arabic, but are mainly used in libraries and bibliographic contexts; BGN/PCGN 1956 provides a geographic‑names‑oriented system.[^65][^66][^67]
- Reality: In practice, many ad‑hoc and national standards exist, leading to numerous spellings for the same person; there is no universally enforced standard, and “no transliterated name can be 100% reliable” for sanctions screening.[^68]
- Tooling: CAMeL Tools (`camel_tools`) offers transliteration via `Transliterator` + `CharMapper` and supports mappings like Buckwalter ↔ Arabic; it’s widely used in Arabic NLP stacks.[^69][^70]


### Persian/Farsi

- OFAC’s “advanced SDN” XML format introduces culture‑specific name parts, flexible ordering, multiple scripts, and a data dictionary of name‑part labels; Treasury explicitly notes support for original scripts and multiple name parts.[^71]
- Iranian/Persian names often combine given names, patronymics, nisbas, and religious/honorific elements; OFAC models these as multiple `aka` and name‑part entries.[^71][^1]
- AML guidance notes that transliteration of non‑Latin scripts can yield “hundreds” of variants when combined with aliasing, making alias tables plus fuzzy matching essential for Farsi names.[^72]


### Russian

- BGN/PCGN romanisation for Russian defines a no‑diacritics mapping from Cyrillic to Latin, but common simplifications (e.g., collapsing `‑iy`/`‑yy` to `‑y`) create multiple canonical Western forms for a single Cyrillic name.[^73][^74]
- Russian surnames are gendered (`‑ov/‑ova`, `‑sky/‑skaya`, etc.), which matters both legally and for matching; screening engines must treat these as expected variants, not distinct individuals by default.[^74][^73]


### Chinese

- Official guidance (e.g., Taiwan’s transliteration rules) adopts Hanyu Pinyin by default, with surname first, given name after, no comma, and only initial letters capitalised (e.g., “Chen Zhiming”).[^75]
- Double‑character surnames (e.g., Ouyang) and married surnames joined by hyphen are also covered; guidelines acknowledge that personal choice can override strict Hanyu rules.[^75]
- PRC naming law requires names in Chinese characters only; Latin letters and numerals are not allowed in official names, though romanised forms appear on passports and overseas registrations.[^76]


### Algorithms in AML practice

- Vendors and reg‑tech blogs describe combining Levenshtein and Jaro‑Winkler edit‑distance metrics with phonetic algorithms such as Soundex and Metaphone for sanctions name screening, especially for transliterated names.[^77][^78]
- Guidance from FIUs explicitly references “calibrating fuzzy matching percentage” so systems alert not only for exact matches but also manipulations; lowering thresholds increases alerts and false positives, so institutions must tune parameters carefully.[^79]
- FinCEN‑related commentary stresses that automated systems must match “Havana” vs “Habana” and handle partial name matches, implying multi‑algorithm fuzzy matching rather than exact string equality.[^72]


### Open‑source tooling

- **OpenSanctions matching API**: Accepts structured FollowTheMoney entities (`Person`, `Company`, etc.) and returns scored candidate matches, with configurable algorithms and batched queries.[^80]
- **FollowTheMoney model**: Underpins OpenSanctions and related projects; models entities and relationships for AML/beneficial‑ownership analysis.[^81][^82]
- Community projects such as `moov-io/watchman` have discussed integrating OpenSanctions FTm datasets to expand their watchlist searches.[^82]

***

## 4. OpenSanctions

- **Scope \& sources**: Aggregates over 320 open sources—UN, EU, OFAC SDN and non‑SDN, BIS lists, national sanctions lists, PEPs, wanted lists—into one graph of “persons and companies of political, criminal, or economic interest”.[^83][^84][^11]
- **PEPs**: Maintains extensive PEP datasets for parliaments/governments across many countries plus EU‑level roles, with an index listing per‑source update frequency and entity counts.[^85][^86]
- **Data model**: Uses FollowTheMoney entities and relationships; documentation explains entities, entity references, and streams for provenance and deduplication.[^87][^81]
- **Bulk \& API**: For each dataset it publishes daily‑updated downloads in FTm JSON, nested JSON, simplified CSV, Senzing JSON, and plain text name lists. A REST API provides search, lookups, and matching endpoints (`/match/sanctions`), authenticated via API key in `Authorization: ApiKey` header.[^88][^89][^15][^7][^10][^80][^87]
- **Freshness**: Dataset pages state that bulk files are updated “once a day” at the same URLs; licensing docs for paying customers reference multiple updates per day across the consolidated database.[^90][^11][^7][^10]
- **Licensing**: Although underlying sources are public, OpenSanctions’ curated database is licensed; any business use (screening, due diligence, embedding into products) requires a bulk‑data licence or paid API usage.[^91][^92][^90]
- **Production readiness**: The “Default” distribution is explicitly described as suitable for screening systems and investigations, with entities that meet quality standards and have been cleaned/deduplicated. Projects like Open Ownership’s OpenScreening demonstrate use of OpenSanctions in real due‑diligence workflows (PEPs + sanctions + beneficial ownership).[^93][^87]

***

## 5. Legal \& compliance for data access

### Deep/dark web providers

- **IntelX (Intelligence X)**
    - Indexes data into “buckets” (e.g., `darknet.tor`, `leaks.public.general`, `web.public.xx`), which can be filtered in the Search API; some buckets are restricted to paid licences.[^94]
    - Licences include a dedicated API licence (~€5,000/year) with a daily search quota (~500 searches/day), required for product integration; includes full intelx.io access.[^95]
    - IntelX positions itself as a lawful OSINT/dark‑web provider; there is no explicit EU/US regulator statement on using IntelX for AML, but the presence of corporate and LE/INT customers suggests accepted use with proper GDPR and local‑law analysis.[^95][^94]
- **DarkOwl**
    - Offers “Vision” Search, Score, Entity, and Ransomware APIs that query Tor, I2P, marketplaces, high‑risk surface web, paste sites, and breach data; advertised as comprehensive dark‑web coverage.[^96][^97]
    - DarkOwl notes that archived darknet documents can meet legal admissibility requirements for investigations, and markets its data for national security, law enforcement, and due‑diligence use cases.[^98]
    - Pricing is not public; prospective customers are directed to contact sales. Legal use in EU/US AML contexts again depends on lawful basis + DPIA, not on the indexing itself.


### GDPR \& AML

- **Lawful basis**
    - AML processes (CDD, transaction monitoring, sanctions screening) in regulated firms typically rely on Article 6(c) “legal obligation”, since AML directives and local laws mandate those processes.[^99][^100]
    - Compliance vendors that aggregate public‑source risk data for clients often rely on Article 6(f) “legitimate interests”, arguing that processing is necessary to help clients meet legal AML/sanctions obligations; ComplyAdvantage explicitly cites Article 6(f) as its basis.[^101][^102]
- **Public data \& transparency**
    - GDPR clarifies that public availability does not remove data‑protection obligations: processing public data still requires a lawful basis, data‑subject notification under Article 14 (with some exemptions), and handling of special categories under Article 9.[^103]
    - Data “manifestly made public” can be processed without explicit consent for some special categories, but controllers must still document legal basis and apply safeguards.[^103]
- **Retention**
    - AML rules require storing identity and transaction records for extended periods (e.g., years after relationship end), while GDPR pushes for storage “no longer than necessary”; regulators expect documented retention schedules that reconcile these, plus minimisation and access controls.[^100][^99]


### Scraping governments (Companies House, EDGAR, OFAC)

- SEC: Data is public domain, but access must comply with a security policy that treats bots and high‑volume automated scraping of `sec.gov` as undesirable; the official EDGAR API with 10‑rps limits is the recommended access method.[^104][^33]
- Companies House: Explicitly expects users to use the official API with Basic‑auth keys and to respect 600–1,200 calls/5‑minute limits; heavy scraping of the web UI is discouraged and may lead to blocks.[^31][^29]
- OFAC: Provides SDN lists as downloadable files and does not publish explicit anti‑scraping terms; best practice is to download the published files as designed rather than crawl the HTML site at high frequency.[^1][^2]
- General: Legal analysis of scraping emphasises ToS/contract law, robots.txt, and computer‑misuse statutes; “ethical web data” guidance suggests scrapers may proceed on public sites with browsewrap ToS as long as they respect rate limits, robots.txt, and other applicable laws, plus GDPR if personal data is processed.[^105][^103]


### Legal basis used by compliance vendors

- ComplyAdvantage states that it processes personal data for AML watchlists and risk intelligence under Article 6(f) legitimate interests, with clients relying on either 6(c) or 6(f) for their own AML obligations; they emphasise strong security and transparency to meet GDPR expectations.[^102][^101]
- OpenSanctions similarly frames itself as compiling open‑source data for OSINT/AML, with bulk data licensing for commercial use; this implies a controller role with its own legitimate‑interest analysis.[^84][^90]

***

## 6. Architecture patterns in production AML systems

### Entity resolution (Sayari, Kharon, ComplyAdvantage)

- **Sayari**
    - Uses a blocking + matching pipeline: first grouping entity references into “blocks” via blocking keys to limit comparisons, then applying rule‑based matching logic across attributes and relationships.[^106]
    - Implements two resolution layers: (1) “identity resolution” that confidently aggregates references into a single entity and (2) “Possibly Same As” (PSA) resolution that groups entities likely to be the same but with lower confidence; PSA groups help analysts explore ambiguous clusters without over‑merging.[^107][^106]
- **Kharon**
    - Focuses on mapping “complex global ownership and control structures” by systematically collecting corporate, regulatory, and media data and building ownership and risk networks (ClearView + GraphCast).[^48][^49]
    - 50‑Plus datasets encode OFAC’s 50% rule by tracing direct, indirect, and aggregated ownership and updating continuously as ownership structures shift.[^49][^47]
- **ComplyAdvantage**
    - Describes an “AI‑driven compliance engine” that uses machine learning and NLP to ingest global watchlists and adverse media and keep data current.[^108]
    - Recent materials state that LLMs are now used to enrich raw data, create granular risk categories (dozens of sub‑types), and reduce false positives, while maintaining explainable audit trails; transaction‑monitoring rules can be authored in natural language and compiled to machine‑readable rules by AI.[^53]


### Graph databases for ownership/risk

- Dun \& Bradstreet adopted Neo4j to power a B2B compliance service for ownership investigation, enabling traversal across historic ownership records in line with new regulatory requirements.[^109]
- KERBEROS Compliance uses Neo4j in an AML compliance‑management system to model relationships and transactions for money‑laundering prevention.[^110]
- TigerGraph markets graph‑based sanctions and AML analytics, including “indirect sanctions exposure” and “time‑aware graphs” that ingest ~50M events/day with sub‑millisecond multi‑hop traversals, explicitly targeting lower false positives and explainable paths.[^111][^112]
- AWS positions Amazon Neptune as a core component in anti‑fraud/AML architectures, combined with Neptune ML and GPT‑style agents for querying and fraud scoring over graph data.[^113][^114]


### Confidence scoring in sanctions screening

- Regulator guidance (e.g., FIU sanctions screening notes) emphasizes tuning fuzzy‑match percentage thresholds as a key control; lower thresholds capture more variants but generate more false positives, so firms must balance detection with operational capacity.[^79]
- OFAC’s “Assessing Name Matches” FAQ provides a qualitative scoring algorithm—step‑wise checks of entity type, number of matching name elements, and similarity of other identifiers (DOB, address, nationality)—to decide if a hit is a true match or a false positive.[^115]
- Commercial data providers like Orbis expose “match scores”/“confidence codes” in their APIs to indicate the quality of entity matches; these scores are used in enrichment workflows and integrated screening engines.[^63]
- Vendors and consultants recommend multi‑factor scoring that combines string similarity, phonetic similarity, identifier overlap, geography, and list‑level risk, with governance over alert thresholds and periodic back‑testing.[^116][^77][^79]


### Handling “same name, different person”

- High false‑positive rates are attributed to simplistic name matching, insufficient context, and poor handling of cultural name variations; guidance stresses moving to multi‑factor and multilingual matching.[^68][^116][^72]
- Recommended approaches:
    - Use additional identifiers (DOB, nationality, addresses, document numbers) alongside name similarity.[^116][^115]
    - Tune fuzzy thresholds differently for retail vs high‑risk segments and by geography.[^78][^79]
    - Apply phonetic and transliteration‑aware algorithms for non‑Latin scripts and maintain alias tables.[^77][^68]
    - Use ML/LLM‑driven triage to downgrade low‑risk hits and prioritise those with strong contextual matches, while retaining clear explanations for regulators.[^116][^53]


### LLMs/NLP in production AML

- ComplyAdvantage explicitly reports using large language models in Mesh to: (1) enrich data and drive granular categorisation in customer screening, (2) allow natural‑language rule definition in transaction monitoring, and (3) keep automated decisions explainable and auditable.[^53]
- Other RegTech and dark‑web monitoring vendors apply ML/NLP to entity extraction, risk classification, and narrative detection across news and dark‑web data.[^96][^108][^98]
- Publicly disclosed architectures still rely on fuzzy matching and graph analytics for core sanctions matching; LLMs are primarily used for enrichment and analyst workflows rather than as the sole entity‑resolution engine.

***

## 7. Deep web \& Telegram sources

### Telegram

- Telegram Bot API allows programmatic access only to chats/channels where the bot is present; structured data includes message text, metadata, media, etc.[^117]
- Rate limits: in a single chat, “avoid sending more than one message per second”; in groups, bots cannot send more than 20 messages per minute; bulk broadcast limit is about 30 messages/second unless paid broadcasts are enabled.[^117]
- There is no official global firehose API for all public channels; broad coverage requires OSINT vendors that crawl or join channels. Some threat‑intel vendors (e.g., Osavul) claim to monitor 150k+ Telegram channels with real‑time updates, offering search, multilingual processing, and AI‑based narrative detection for risk intelligence. Flashpoint, for example, integrates Telegram posts into its Social Risk Score for vulnerability chatter, showing active commercial aggregation of Telegram data for security analytics.[^118][^119]


### IntelX, DarkOwl specifics

- **IntelX**
    - Buckets distinguish darknet (Tor/I2P), public web by region, pastes, leaks, etc.; filters allow targeted searches by bucket in the Search API.[^94]
    - API licence (~€5k/year) includes intelx.io access and ~500 searches/day; Researcher (~€2.5k/year) is lower‑tier human access; Identity Portal (~€7.5k/year) is a higher‑end licence.[^95]
- **DarkOwl**
    - Search API queries an 8+ year archive across Tor, I2P, darknet markets, open FTP, high‑risk surface web, data breaches, etc., and returns snippets or full documents around matches.[^96]
    - API docs and cheat sheets are available via DarkOwl’s developer resources, but pricing is via sales; DarkOwl promotes use for due diligence, supply‑chain risk, and national‑security investigations.[^97][^98]


### Court‑record aggregation and APIs

- **Open‑source aggregation**
    - In the US, Free Law Project’s Juriscraper library scrapes opinions, PACER content, and oral arguments across federal and state courts; it underpins CourtListener and has scraped tens of millions of records. Beyond the US, there is no comparably mature open‑source aggregator spanning many jurisdictions.[^120]
- **Non‑US court APIs**
    - UK: The National Archives “Find Case Law” API provides access to court judgments and tribunal decisions (full‑text search, filters by court code and party names), under an Open Justice Licence. HMCTS also exposes some aggregate judicial/court statistics via open‑data APIs (e.g., through third‑party EU API marketplaces), but not individual case dockets as in PACER.[^121][^122]
    - EU: The European Court Database (CDB) API provides routing information on which court is competent under various EU instruments, not full case content. Court judgments in many EU states are published but often lack standardised public APIs; access is often via national open‑data portals or bespoke arrangements.[^123]
    - UAE: Dubai Courts expose an open API dataset on cassation‑level judgments (“courts_principles‑open‑api”) via the Dubai Pulse portal, with structured fields like rule type, year, serial, keywords, and case numbers; access requires Dubai Courts’ approval for some uses.[^124]

***

If you want, the next step can be to translate this into a concrete platform design: which sources to cache locally vs hit via API, how to design your matching/resolution pipeline (e.g., FTm‑based graph + fuzzy name layer), and where LLMs give you real lift versus just marketing.
<span style="display:none">[^125][^126][^127][^128][^129][^130][^131][^132][^133][^134][^135][^136][^137][^138][^139][^140][^141][^142][^143][^144][^145][^146][^147][^148][^149][^150][^151][^152][^153][^154][^155][^156][^157][^158][^159][^160][^161][^162]</span>

<div align="center">⁂</div>

[^1]: https://ofac.treasury.gov/media/29976/download?inline

[^2]: https://ofac.treasury.gov/faqs/topic/1641

[^3]: https://www.lenzo.ai/blog/screening-frequency-when-daily-sanctions-checks-pay-off

[^4]: https://easyofac.com/site/docs/endpoint/companySearch

[^5]: https://api.ofac-api.com/documentation/v3/index.html

[^6]: https://www.trade.gov/consolidated-screening-list

[^7]: https://data.commerce.gov/consolidated-screening-list-api

[^8]: https://api.store/eu-institutions-api/directorate-general-for-financial-stability-financial-services-and-capital-markets-union-api/consolidated-list-of-persons-groups-and-entities-subject-to-eu-financial-sanctions-api

[^9]: https://www.opensanctions.org/datasets/un_sc_sanctions/

[^10]: https://www.scribd.com/document/556043649/General-XML-Help

[^11]: https://www.opensanctions.org/datasets/eu_fsf/

[^12]: http://www.amlc.gov.ph/un-sanctions-list/unsc-consolidated-lists

[^13]: https://www.opensanctions.org/articles/2026-01-28-dataset-browser/

[^14]: https://www.gfsc.gg/news/sanctions-notice-uk-sanctions-list-1

[^15]: https://www.opensanctions.org/faq/154/api-usage-limits-optimization/

[^16]: https://www.opensanctions.org/datasets/gb_fcdo_sanctions/

[^17]: https://service.aeb.com/hc/en-us/articles/41502799947281-End-of-the-BOE-List-and-transition-to-the-UKSL

[^18]: https://www.bis.gov/entity-list

[^19]: https://www.ecfr.gov/current/title-15/subtitle-B/chapter-VII/subchapter-C/part-744/appendix-Supplement No. 4 to Part 744

[^20]: https://www.bis.gov/licensing/guidance-on-end-user-and-end-use-controls-and-us-person-controls

[^21]: https://www.bis.gov/licensing/end-user-guidance/denied-persons-list-dpl

[^22]: https://blog.opencorporates.com/2025/02/13/getting-started-with-the-opencorporates-api/

[^23]: https://knowledge.opencorporates.com/knowledge-base/api-authentication-authorisation/

[^24]: https://www.findmymoat.com/tools/opencorporates

[^25]: https://support.lusid.com/docs/gleif

[^26]: https://rapidlei.com/knowledge-base/publish-lei-to-the-gleis-database/

[^27]: https://www.gleif.org/en/lei-data/gleif-golden-copy

[^28]: https://offshoreleaks.icij.org/pages/database

[^29]: https://bellingcat.gitbook.io/toolkit/more/all-tools/icij-offshore-leaks-database

[^30]: https://github.com/neo4j-graph-examples/icij-offshoreleaks

[^31]: https://developer-specs.company-information.service.gov.uk/guides/rateLimiting

[^32]: https://stackoverflow.com/questions/56458315/companies-house-rate-limit-handling-with-ratelimit-library

[^33]: https://chguide.co.uk/rest-api/faq/authentication

[^34]: http://forum.companieshouse.gov.uk/t/obtaining-api-key/8155

[^35]: https://tldrfiling.com/blog/sec-edgar-api-guide/

[^36]: https://dealcharts.org/blog/sec-edgar-api-guide

[^37]: https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/

[^38]: https://blog.gdeltproject.org/announcing-the-gdelt-context-2-0-api/

[^39]: https://h-toss.com/gdelt-api-request-failed-please-limit-requests-to-one-every-5-seconds/

[^40]: https://docs.hydrolix.io/latest/self-managed/tutorials/gdelt-data/

[^41]: https://drkblake.com/gdeltintro/

[^42]: https://www.gdeltproject.org/data.html

[^43]: https://blog.gdeltproject.org/ukraine-api-rate-limiting-web-ngrams-3-0/

[^44]: https://www.saasworthy.com/product/sayari/pricing

[^45]: https://www.g2.com/products/sayari/pricing

[^46]: https://www.applytosupply.digitalmarketplace.service.gov.uk/g-cloud/services/979830906460919

[^47]: https://documentation.sayari.com/api/api-clients/go

[^48]: https://documentation.sayari.com/api/api-clients/python

[^49]: https://documentation.sayari.com/api/key-concepts/requests

[^50]: https://www.kharon.com/data/crypto

[^51]: https://www.kharon.com/data/50-plus

[^52]: https://www.kharon.com/resources/product-insights/compliance/the-clearview-advantage-visualizing-complex-risk-networks-for-better-decision-making

[^53]: https://www.kharon.com/resources/article/sanctions/sanctions-50-percent-rules-and-beyond-complex-ownership-structures-and-hidden-compliance-risks

[^54]: https://complyadvantage.com/integration/

[^55]: https://complyadvantage.com/pricing/

[^56]: https://complyadvantage.com/insights/data-privacy-and-security-essentials-in-complyadvantage-mesh/

[^57]: https://docs.mesh.complyadvantage.com/docs/simple-step-by-step-integration

[^58]: https://www.library.hbs.edu/databases-cases-and-more/databases/wirescreen

[^59]: https://wirescreen-site-18b19584e982f8b1e352499.webflow.io

[^60]: https://tadviser.com/index.php/Product:SPARK-Interfax

[^61]: https://group.interfax.ru/ftproot/files/Spark_en.pdf

[^62]: https://www.vendr.com/marketplace/refinitiv

[^63]: https://developers.lseg.com/en/api-catalog/customer-and-third-party-screening/world-check-one-api

[^64]: https://developers.lseg.com/en/api-catalog/customer-and-third-party-screening/world-check-one-api/quick-start

[^65]: https://docs.maltego.com/en/support/solutions/articles/15000036595-bvd-orbis

[^66]: https://www.trustradius.com/products/moody-s-orbis/pricing

[^67]: https://www.applytosupply.digitalmarketplace.service.gov.uk/g-cloud/services/825269110323107

[^68]: https://docs.reltio.com/en/applications/data-integrations/data-enrichment-integrations-at-a-glance/reltio-enrichment-with-moodys-orbis-at-a-glance/reltio-enrichment-with-moodys-orbis-set-up

[^69]: https://en.wikipedia.org/wiki/ISO_233

[^70]: https://fincom.co/multilingual-sanctions-screening/

[^71]: https://cdn.standards.iteh.ai/samples/4118/2f03c828842c4055a5619c1bded39381/ISO-233-2-1993.pdf

[^72]: https://transliteration.eki.ee/pdf/Arabic_2.2.pdf

[^73]: https://camel-tools.readthedocs.io/en/latest/api/utils/transliterate.html

[^74]: https://coredo.eu/false-positives-in-sanctions-screening-how-to-legally-reduce-false-matches/

[^75]: https://www.linkedin.com/posts/abdullah-ashraf-english-arabic-translator_nlp-arabicnlp-cameltools-activity-7359183190751637505-fZQW

[^76]: https://ofac.treasury.gov/recent-actions/20150105

[^77]: https://fincom.co/aml-name-screening-not-simple/

[^78]: https://en.wikipedia.org/wiki/BGN/PCGN_romanization_of_Russian

[^79]: https://geonames.nga.mil/geonames/GNSSearch/GNSDocs/policies/Russia_Country_Policy_webversion_Latest.pdf

[^80]: https://english.moe.gov.tw/dl-5189-1A722C14-A36F-4EFC-B5D3-1BD4849F9144.html

[^81]: https://en.wikipedia.org/wiki/Naming_laws_in_China

[^82]: https://www.finextra.com/blogposting/29113/jaro-winkler-vs-levenshtein-choosing-the-right-algorithm-for-aml-screening

[^83]: https://www.fic.na/uploads/Publications/Guidance Notes/2024 Guidance Notes/Guidance Note 02 of 2024 Sanctions Screening Systems .pdf

[^84]: https://integrated.finance/insights/articles/partner-ecosystem-series-complyadvantage

[^85]: https://complyadvantage.com/insights/ai-in-the-complyadvantage-platform-now-and-the-future/

[^86]: https://dataresearchcenter.org/library/all/

[^87]: https://www.opensanctions.org/docs/api/matching/

[^88]: https://www.opensanctions.org/docs/entities/

[^89]: https://github.com/moov-io/watchman/issues/353

[^90]: https://bellingcat.gitbook.io/toolkit/more/all-tools/opensanctions

[^91]: https://www.21analytics.co/blog/opensanction-open-source-approach-compliance/

[^92]: https://dataresearchcenter.org/library/default/

[^93]: https://www.opensanctions.org/datasets/sources/?scope=peps

[^94]: https://www.opensanctions.org/datasets/us_bis_denied/

[^95]: https://learn.microsoft.com/en-us/connectors/opensanctions/

[^96]: https://www.linkedin.com/pulse/introducing-new-opensanctions-api-opensanctions

[^97]: https://www.linkedin.com/posts/opensanctions_using-the-opensanctions-api-activity-7171178655895818241-7s88

[^98]: https://www.opensanctions.org/licensing/

[^99]: https://www.opensanctions.org/datasets/peps/

[^100]: https://www.openownership.org/en/news/connecting-beneficial-ownership-peps-and-sanctions-data-with-openscreening/

[^101]: https://blog.intelx.io/2022/11/19/price-increase-2023/

[^102]: https://help.intelx.io/docs/api/bucket/

[^103]: https://www.darkowl.com/products/search-api/

[^104]: https://www.darkowl.com/api-resources/

[^105]: https://www.darkowl.com/use-cases/national-security-and-law-enforcement/

[^106]: https://amiqus.co/balancing-gdpr-and-aml-in-legal-practice

[^107]: https://complyadvantage.com/insights/anti-money-laundering/gdpr-aml/

[^108]: https://fintech.global/2025/12/02/aml-vs-gdpr-compliance-risks-for-professionals/

[^109]: https://iapp.org/news/a/publicly-available-data-under-gdpr-main-considerations

[^110]: https://www.reddit.com/r/learnpython/comments/oo26q8/if_i_web_scrape_the_sec_website_for_my_web_app/

[^111]: https://ethicalwebdata.com/2025/01/27/is-web-scraping-legal-navigating-terms-of-service-and-best-practices/

[^112]: https://documentation.sayari.com/sayari-library/entity-resolution/entity-resolution

[^113]: https://sayari.com/resources/tutorial-videos/possibly-same-as-entities-resolution/

[^114]: https://go.neo4j.com/rs/710-RRC-335/images/Neo4j-case-study-Dun-Bradstreet-EN-A4.pdf

[^115]: https://go.neo4j.com/rs/710-RRC-335/images/Neo4j-case-study-Kerberos-EN-A4.pdf

[^116]: https://www.tigergraph.com/blog/how-to-find-indirect-sanctions-exposure-by-following-connection-paths/

[^117]: https://www.tigergraph.com/blog/time-aware-graphs-solving-temporal-risk-in-aml/

[^118]: https://aws.amazon.com/blogs/apn/how-aws-partners-can-deliver-anti-fraud-solutions-using-aws-genai-and-amazon-neptune-graph-capabilities/

[^119]: https://aws.amazon.com/neptune/graph-and-ai/

[^120]: https://ofac.treasury.gov/faqs/topic/1591

[^121]: https://www.sardine.ai/blog/rules-to-reduce-false-positives-in-sanctions-screening

[^122]: https://www.reddit.com/r/TelegramBots/comments/14zqe0z/does_api_limit_all_messages_sent_by_the_bot_to/

[^123]: https://core.telegram.org/bots/faq

[^124]: https://www.osavul.cloud/solutions/nebula/telegram-osavul

[^125]: https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/1057741/280222_Consolidated_List_Format_Guide.pdf

[^126]: https://www.bis.gov/search/results?searchBar=Entity+List+full+CSV

[^127]: https://platform.openai.com/docs/guides/rate-limits

[^128]: https://blog.gdeltproject.org/behind-the-scenes-api-quotas-the-impact-of-a-fraction-of-a-qps/

[^129]: https://www.youtube.com/watch?v=wxqCfVmQawY

[^130]: https://deepstrike.io/blog/dark-web-data-pricing-2025

[^131]: https://dataintelo.com/report/dark-web-monitoring-market

[^132]: https://www.darkowl.com/blog-content/the-darknet-economy-of-credential-data-keys-and-tokens/

[^133]: https://www.osint.industries/industries/aml

[^134]: https://docs.world.org/api-reference/developer-portal/verify

[^135]: https://www.hozint.com/2023/04/how-to-conduct-osint-on-telegram-for-real-time-risk-intelligence/

[^136]: https://ipsoeu.github.io/ips-explorer/case/60045.html

[^137]: https://free.law/open-source-tools/

[^138]: https://amlwatcher.com/blog/fincen-beneficial-ownership-rule-cta-compliance-screening/

[^139]: https://api.store/united-kingdom-api/government-digital-service-api/judicial-and-court-statistics-api

[^140]: https://www.cicerai.com/blogs/best-free-legal-research-tools

[^141]: https://community.openai.com/t/understanding-api-limits-and-free-tier/498517

[^142]: https://developers.glean.com/get-started/rate-limits

[^143]: https://blog.gdeltproject.org/gdelt-geo-2-0-api-debuts/

[^144]: https://flashpoint.io/resources/product-updates/flashpoint-enhances-social-risk-score-with-telegram/

[^145]: https://www.gov.uk/guidance/access-hmcts-data-for-research

[^146]: https://www.dubaipulse.gov.ae/data/courts-records/courts_principles-open-api

[^147]: https://www.darkowl.com/webinars/webinar-transcription-new-regulations-and-what-they-mean-for-your-supply-chain/

[^148]: https://nationalarchives.github.io/ds-find-caselaw-docs/public

[^149]: https://ai.google.dev/gemini-api/docs/rate-limits

[^150]: https://developers.google.cn/webmaster-tools/limits?hl=en

[^151]: https://docs.cloud.google.com/chronicle/docs/reference/backstory-api-quotas

[^152]: https://developers.mobile-text-alerts.com/api-basics/rate-limits

[^153]: https://github.com/alex9smith/gdelt-doc-api/blob/main/README.md

[^154]: https://drkblake.com/wp-content/uploads/2020/06/GDELT-Headline-Scrape.html

[^155]: https://github.com/alex9smith/gdelt-doc-api/issues/5

[^156]: https://www.bis.gov/search/results?searchBar=Download+the+Entity+List+(PDF)

[^157]: https://ecscreening.com/index.php/blog/31-know-your-sanctions-lists-denied-person-list-commerce

[^158]: https://www.sanctions.io/blog/bis-entity-list

[^159]: https://research-compliance.umich.edu/faqs/which-restricted-party-lists-does-u-m-screen-against

[^160]: https://www.commerce.gov/tags/entity-list

[^161]: https://wilmarth-associates.com/updated-searchable-consolidated-screening-list/

[^162]: https://rsp.uni.edu/export-controls-screening-lists

