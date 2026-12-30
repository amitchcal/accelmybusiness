# Progress and release gate

Baseline: 29 December 2026. Recovered 25 user stories across 8 epics; no prior app source code recovered. All story acceptance criteria remain pending until fully proven.

| Phase | State | Evidence |
|---|---|---|
| 0 Foundation | Local foundation PASS; hosted gate pending | Next.js production build, strict TypeScript, 23 tests (13 utility, 10 database security), migration, routing/redaction/economics modules |
| 1 Governance & Business Brain | Local implementation complete | US-1.1–1.3 and US-2.1–2.3; hosted acceptance pending. |
| 2 Research, offers, funnels, pages | Local implementation complete | US-3.1–3.3 and US-4.1–4.3; hosted acceptance pending. |
| 3 Paid acquisition | Local implementation complete | US-5.1–5.3; hosted and live platform acceptance pending. |
| 4 SEO/GEO/content | Local implementation complete | US-6.1–6.4; hosted and live platform acceptance pending. |
| 5 CRM/automation/payments | Local sandbox implementation complete | US-7.1–7.4; hosted and live integration acceptance pending. |
| 6 Analytics/reporting/QA | Local implementation complete; staging gate pending | US-8.1–8.2; consolidated 15-point acceptance checklist. |

## Phase 0 verification
- 23/23 Vitest checks passed, including actual PostgreSQL RLS with PGlite and mocked Supabase authentication.
- TypeScript and Next.js production build passed.
- Hosted Supabase migration, Auth API and advisor checks not performed. No cloud database modified.
- AI provider implementations and actual inference are disabled; routing and adapter contract verified.
- Full story acceptance remains unverified (US-1.1 tenant API and audit log; US-1.2 persisted UI calculator; US-2.3 end-to-end upload review, amongst others).
- No production release, live integrations, or real customer data authorized.

See docs/FOUNDATION.md for design decisions, assumptions, and pending checks.

## US-1.1: Workspace isolation and role-based access (local implementation)
- Implemented authenticated workspace list, detail and rename APIs, plus sign-in/sign-out and a role-aware workspace page.
- Database RPCs execute as the authenticated invoker under RLS. Only workspace owners/admins may rename; no tenant identifier, role or membership is writable by the client.
- Denied valid-ID read/rename attempts through these RPCs are logged to a private append-only audit table with verified actor, attempted ID, operation and timestamp; inaccessible and nonexistent IDs return the same generic 404.
- Local PostgreSQL/RLS-backed HTTP handler tests cover two agencies, an unassigned workspace in the same agency, nonexistent IDs, all five roles, anonymous access, spoofed fields, cross-origin mutation and generic failures. Next step: hosted two-account Auth/PostgREST verification and audit query using an authorized sandbox.
- Direct raw PostgREST queries remain RLS-filtered but are not guaranteed to emit a denied-row audit entry. Future domain API routes must explicitly implement this audit contract. No hosted Supabase changes, real client data, new account provisioning or live integrations were performed.
- Status: **local PASS, hosted acceptance pending**. US-1.2 (persisted economics calculator) is the next implementation story once this baseline is checked in.


## US-1.2: Agency unit economics (local implementation)
- Client-specific calculator, live deterministic preview, 18% GST uplift, MAC, ROAS, MER, LTV:CAC, actual CPA and net media/lead cost limits; red CPA-above-MAC and unprofitable-offer warnings.
- Immutable saved campaign/scenario snapshots; canonical integer paise/basis points; independent SQL calculation; no direct write permissions. Owner/admin/manager save; editor/viewer preview and read. Cross-tenant denials are audited.
- 48 automated checks passed (15 new), including SQL/TypeScript parity, precision, persistence, role restrictions, direct tampering and cross-tenant attempts.
- TypeScript, production build and HTTP route smoke checks passed. Browser interaction smoke script added, but this executor lacks a usable Chromium binary; browser interaction remains unverified.
- US-1.1 GitHub Actions CI passed. Hosted Auth/PostgREST and browser end-to-end acceptance for US-1.1/1.2 remain pending. Campaign data is manually entered; automated ad platform monitoring is deferred to paid acquisition stories.
- Next implementation: US-1.3 centralized human-in-the-loop approval queue.


## US-1.3: Central human approval queue (local implementation; simulation only)
- Centralized cross-workspace queue, scoped read/submit endpoints, plain-text before/after review, explicit approval/rejection, and role checks. Five high-risk action types supported; only owner/admin/manager may decide.
- Database generates and verifies a SHA-256 reviewed-envelope fingerprint; immutable payload and review state, replay-safe request IDs, transactional audit events, and denied-target logging. A separately authorized simulation step writes a local receipt only. Real outbound actions remain disabled.
- 64 automated checks passed (16 new), including pending/rejected execution denial, stale hashes, idempotency, cross-tenant/role checks and audit actor/hash.
- TypeScript, production build and all five HTTP smoke checks passed.
- US-1.2 GitHub Actions CI passed. Hosted Auth/PostgREST, interactive browser acceptance and real AI/workflow adapter integration remain pending. No credentials or live services accessed.
- Next implementation: US-2.1 Four-Organ Business Brain and versioned RAG knowledge base.


## US-2.1: Four-organ Business Brain (local implementation)
- Nine-question sequential interview covering four organs, immutable release candidates, SHA-256 owner-only sign-off, atomic publication and archive of previous active version.
- Four documents and nine local lexical pgvector chunks per release; 1536-dimensional vectors, cosine HNSW index created. Active-only scoped evidence retrieval with sources and gap admission. Exact price recall and deliberately missing fact: 10/10 deterministic stress checks verified in local fixtures.
- 79 automated checks passed (15 new). TypeScript, production build and four HTTP smoke checks passed. US-1.3 GitHub Actions CI passed.
- Fixed guided interview (not adaptive AI), lexical feature vectors (not provider semantic embeddings), and deterministic stress test (not external AI reasoning). Unsaved interview answers remain in browser memory until final submit. Hosted Auth/PostgREST and interactive browser verification remain pending.
- Next implementation: US-2.2 five-layer prompt library and reusable skill registry.


## US-2.2: Prompt & Skill Vault (local implementation)
- Five-layer templates, trigger/negative house rules, five categories, three configurable model tiers, automatic variable schema, revision-safe edits.
- Active signed-off Brain injection from scoped database RPC; exact structured prompt and deterministic source-backed local packet, [VERIFY]/[PROOF NEEDED] flags, hash and no provider substitution. No live inference endpoint. Mock adapter contract checks exact reviewed hash and best-effort PII detection before invocation.
- 95 automated checks passed (16 new); strict TypeScript, production build and four HTTP smoke tests passed. US-2.1 GitHub Actions CI passed.
- Local packet is not externally generated content. Durable external-review approval, provider adapters, hosted Auth/PostgREST and browser validation remain pending.
- Next implementation: US-2.3 automated PII scrubber and reviewed pre-send preview.

## US-2.3: Automated anonymization and PII scrubber (local implementation)
- CSV, WhatsApp exports, transcripts, plain text and prepared skill prompts; bounded input, stable request-local C001 aliases, structured column masking and best-effort regex detection of contact, financial and government identifiers.
- Workspace-scoped actor-bound, 30-minute exact-content review receipts; HMAC-authenticated registration and review RPCs, immutable metadata, human acknowledgment and replay-safe simulation. Raw input, name mappings and masked documents are not persisted by the app. No external inference enabled.
- 110 automated checks passed (15 new), including header preservation, redaction, HMAC verification, altered content, access control and simulation audit. TypeScript, production build and three HTTP smoke checks passed. US-2.2 GitHub Actions CI passed.
- Hosted secret provisioning, Auth/PostgREST and interactive browser checks, Tier 3 detection, actual provider dispatch gate and live transmission acceptance remain pending. Zero raw identifiers transmitted is simulation metadata, not proof of anonymization or legal compliance.
- Next implementation: US-3.1 DEPTH research, competitor teardown and voice-of-customer miner.

## US-3.1: DEPTH research, competitor teardown and voice-of-customer miner (local implementation)
- Authenticated workspace evidence intake: 2–30 pasted ads, 30–50 distinct reviews, optional supplementary sources; exact quotes with source IDs and URLs, duplicate and PII screening, manual privacy acknowledgment. No source scraping or external inference.
- Deterministic six-theme three-column Gap Map, verbatim pain/desire signals with unclassified review access, weighted evidence-priority scorecard and one-page decision/pre-mortem. Every candidate and advertised statement remains [VERIFY]. Human source check needs two distinct publisher/site-family/quote sources, explicit acknowledgment and explanation; it records an assertion, not verified fact.
- Local downloadable JSON packet, no persisted research inputs/outputs or browser storage. Workspace authorization and denied-target audit RPC, owner/admin/manager/editor only.
- 123 automated checks passed (13 new), TypeScript, production build and three HTTP smoke checks passed. US-2.3 GitHub Actions CI passed.
- Tier 1/2 semantic inference, true external corroboration and source independence, durable research history, Offer/Audience handoff, hosted Auth/PostgREST and interactive browser verification remain pending. Keyword-based research does not establish market demand.
- Next implementation: US-3.2 STACK Offer Builder & Value Ladder Architect.

## US-3.2: STACK offer builder and value ladder (local implementation)
- Guided Offer Doc and Audience Profile v2 excerpt attachments, specific outcome/time compression, controlled assurance category and terms, bonuses, Good/Better/Best pricing with middle tier highlighted, subjective Value Equation, three MAGIC naming candidates and five-level value ladder.
- Exact integer paise calculations with conservative basis-point margin and independently enforced SQL target for all four paid levels. Scoped immutable offer snapshots, SHA-256 payload fingerprint, complete human checklist and one terminal internal approval/rejection; role and tenant denial auditing. No automatic publishing/spending or external inference.
- 135 automated checks passed (12 new), TypeScript, production build and three HTTP smoke checks passed. US-3.1 GitHub Actions CI passed.
- Manual attachments rather than automatic Brain/DEPTH handoff, estimated contribution rather than net profit, no legal certification or Tier 1 inference. Hosted Auth/PostgREST, browser acceptance and downstream PATH integration remain pending.
- Next implementation: US-3.3 PATH Funnel Blueprint & Trust-Sequencing Mapper.

## US-3.3: PATH funnel blueprint and trust sequencing (local implementation)
- Six funnel patterns, declared-goal and audience-readiness/price heuristic, manual override, exact approved STACK version/tier linkage and ₹99 workshop entry-price eligibility. Message match, quick proof early, full objections before handoff, lead opt-in before nurture and separate follow-up steps. Claims remain [VERIFY].
- Unticked optional order bump/upsell; exact paise and basis-point checkout and blended AOV scenario with independent SQL arithmetic and half-up aggregate rounding. AOV is conditional on initial paid buyers, not conversion forecast or profit. Scoped immutable planning snapshots, template version, SHA-256 hash, audit, export and approved offer handoff.
- 149 automated checks passed (14 new), TypeScript, production build and three HTTP smoke checks passed. US-3.2 GitHub Actions CI passed.
- Tier 2 inference, hosted Auth/PostgREST and browser acceptance, actual page generation and external integrations, proof/claims and add-on commercial validation remain pending. Goal/price recommendations and timing are heuristic, not observed conversion performance. No deployment or live actions.
- Epic 3 local implementation complete (US-3.1–3.3), not production acceptance. Next implementation: US-4.1 Blueprint-to-Landing-Page Generator.

## US-4.1: Blueprint-to-landing-page generator (local draft implementation)
- Scoped exact PATH/active Brain snapshot, Brain-seeded editable public copy, five compatible page templates, locked message match, mobile responsive CSS, sticky 48px CTA, inert +91 phone form, proof/testimonial/image/video placeholders, approximate grade 5–7 readability gate.
- Immutable draft and review receipts, 60-point local structural/manual/hard-block checklist, explicit role-scoped manual attestations with no override of blockers. Draft-only exports: HTML/CSS, Next.js static template, Elementor 0.4 JSON HTML widget, gate report. No publish API, active form, external scripts or inference.
- 161 automated checks passed (12 new), TypeScript, production build and three HTTP smoke checks passed. US-3.3 GitHub Actions CI passed. Local Chromium executable is unavailable; interactive preview/device verification not run.
- Elementor actual import, hosted Auth/PostgREST and browser E2E, Tier 2 inference, verified proof/assets, final tax/terms/links and integrations remain pending. Standalone CSS, not native Tailwind source. Manual checklist is a working local 60-point gate and not legal certification or the full US-4.3 scanner.
- Next implementation: US-4.2 Interactive Lead-Magnet Micro-Tool Builder.

## US-4.2: interactive lead magnet micro-tool builder (local implementation)
- Strict input/rule/output templates for fixed-rate EMI, ROI scenario, fee estimator, configurable budget band and neutral three-question self-assessment. Exact bounded integer/rational math, visible rule and trace, local interactive preview; no arbitrary expressions or visitor data persistence.
- Independently computed SQL test cases (three per immutable version), exact hash and role-bound human verification with three manually entered integer results, mismatch/rejection replay protection. Only verified versions unlock standalone HTML and sandboxed iframe export; fixed browser runtime parity-tested in Node VM. No publishing, lead collection, external inference or tracking.
- 174 automated checks passed (13 new), TypeScript, production build and three HTTP smoke checks passed. US-4.1 GitHub Actions CI passed. Local Chromium binary remains unavailable.
- Hosted Auth/PostgREST/browser and target-host embed acceptance, Tier 1 inference, arbitrary custom logic, lead integration, real lender/fee validation and publication/compliance remain pending.
- Next implementation: US-4.3 India Regulatory & Dark Pattern Compliance Auditor.

## US-4.3: India regulatory and dark-pattern compliance auditor (local implementation)
- 22 versioned checks including all 13 CCPA dark patterns, ASCI substantiation, DPDP readiness/marketing consent, policy links, Meta attributes and Google misrepresentation. Accepts pasted public-facing ad, landing and checkout text/flow observations or exact saved landing source. SQL scans text signals and known template deficiencies, records immutable hash-bound findings; unknown and issues block internal clearance.
- Owner/admin/manager exact-version human clearance or rejection; no override of unknown/blocked findings, stale hash, replay, direct writes or cross-tenant access. Compliance-only database prerequisite and downloadable report; no external publishing, no legal certification. Existing landing drafts contain hard blockers.
- Rules are English-oriented heuristics plus self-reported human observations, not actual live-flow inspection, policy-link verification or proof. Tier 1 AI, hosted Auth/PostgREST, real browser/checkout tests, sector-specific legal review and outbound payload binding remain pending.
- 185 automated checks passed (11 new), strict TypeScript, production build, three HTTP smoke checks passed. US-4.2 GitHub Actions CI passed; Chromium unavailable.
- Epic 4 local implementation complete (US-4.1–4.3), not production acceptance. Next: US-5.1 Meta Ads 2026 Campaign & Creative Concept Studio.

## US-5.1: Meta campaign and creative concept studio (local planning implementation)
- Approved STACK offer/tier and exact saved economics linkage; two-campaign Testing ABO/Scaling CBO or three-ad-set Testing/Winners/Retargeting, named ad hierarchy, phased non-additive budgets and intended cold exclusions (buyers 180d, leads and engaged 30d). 80/20 internal net budget default for three-set structure, exact integer scenario at net CPL/CPA ceiling and per-ad-set 50-event reference, not forecast.
- Six distinct fixed concept briefs with evidence and neutral replacement templates; conservative source-copy screening, no second-person personal attributes copied into generated text, Reels 9:16 and internal feed 4:5 guides, dynamic ID-based UTM parameter template. All claims, assets and live placement/audience controls require review.
- Immutable plan hash, scoped database RLS and exact central human-review envelope, review link and compliance-not-verified/launch-disabled gate; zero economics blocks queue submission. No actual account, audience, tracking, publishing or spend integration.
- 196 automated checks passed (11 new); strict TypeScript, production build and four HTTP smoke checks passed; local Chromium remains unavailable. US-4.3 GitHub Actions CI passed.
- Tier 1/2 inference, custom tailored copy, actual creative assets, hosted Auth/PostgREST and browser checks, platform policy/safe zone/audience overlap and exact compliance-to-outbound binding remain pending. Next: US-5.2 Google Ads Search, PMax & Negative Keyword Manager.

## US-5.2: Google Ads Search, PMax and negative keyword manager (local planning implementation)
- English keyword seeds and public HTTPS URL; deterministic buying-intent lexical clustering, normalized deduplication, explicit held-term reasons, selectable India B2B negative phrase categories and custom negatives, phrase/exact matches. No search-volume/CPC assumptions or broad keywords.
- Each eligible group gets 15 distinct ≤30-char headlines and 4 ≤90-char descriptions, neutral theme-aware templates, callout/sitelink candidates (no invented destination), separate PMax asset-group briefs with optional search themes and media/identity checklist, ID-based ValueTrack final URL suffix.
- Immutable SQL plan and exact hash, central human approval envelope, server-enforced paused Search CSV export (ad groups, keywords, RSAs, negatives; isolated paused campaign prerequisite); two zero-record legacy GCLID weekly conversion templates with +0530 IST metadata. No external connection, real conversion data or live publishing. User must verify actual account template, consent and Editor import.
- 207 automated checks passed (11 new); strict TypeScript, production build and four HTTP smoke checks passed; Chromium unavailable. US-5.1 GitHub Actions CI passed.
- Tier 2 AI, semantic clusters/market demand, actual asset/URL/policy validation, hosted Auth/PostgREST, browser checks, actual Google Ads Editor/legacy or enhanced conversion import, account-specific PMax assets, and outbound compliance binding remain pending. Next: US-5.3 Tracking QA, CAPI Deduplication & Funnel Leak Diagnostician.

## US-5.3: Tracking QA, CAPI deduplication and funnel leak diagnostician (local implementation)
- Strict seven-day normalized Meta/Google CSV intake and exact-window aggregate frequency; optional redacted browser/server event sample and eight manually observed tracking checks. Missing data is never replaced with invented metrics. Role-scoped saved economics access and independent SQL recalculation, denied-access audit.
- Weighted CPM/CTR/hook/hold/connect/LP CVR/net CPL/gross CPA, independently supplied gross-basis business MER, exact saved MAC and net lead-cost ceiling; ranking heuristic compares days 1–3 and 5–7 or cost breaches. Cold frequency >3 plus both adverse trends flags creative fatigue. At most three advisory actions, request-local SHA-256 report with JSON export; no persistence of imported data or reports, no external inference, no auto-spend.
- 218 automated checks passed (11 new), strict TypeScript, production build, four HTTP smoke checks passed. US-5.2 GitHub Actions CI passed. Local Chromium unavailable.
- Normalized templates require manual mapping; no actual platform dedup verification, external causal diagnosis, live API/MCP, hosted Auth/PostgREST or interactive browser acceptance. The GST assumption follows US-1.2. Epic 5 locally implemented, not production accepted.
- Next: US-6.1 Technical SEO & AI-Crawler (GEO) Audit Engine.

## US-6.1: Technical SEO & AI-crawler (GEO) audit engine (local implementation)
- Single-page public HTTPS snapshot intake and opt-in workspace-host-allowlisted crawler. Robots first, dedicated user agent, checked DNS-pinned public IPv4, TLS, no redirects or credentials, bounded requests and process-local throttling. Live network disabled by default and not tested.
- Five crawler directives, HTTP response, noindex/none, canonical, title, meta description, H1/H2, bounded static HTML text inspection, and basic JSON-LD context/type/selected property checks. Optional independent JS-disabled-browser, index, AI citation and authority observations, p75 LCP/INP/CLS with date/scope/device; unknown is not imputed. Four pillar scores of known checks with coverage; maximum five prioritized findings.
- Exact report hash/30-minute HMAC workspace receipt, owner/admin/manager review attestation before server-generated text report export. No raw evidence retention, durable review history, inference or outbound delivery. Separate server key required for export.
- 228 automated checks passed (10 new); strict TypeScript, production build and four HTTP smoke checks passed. US-5.3 GitHub Actions CI passed. Chromium executable unavailable.
- Actual browser JS-disabled rendering, full site crawl, live network security acceptance, full schema validation and rich-result eligibility, independent field/index/citation integrations, distributed rate limits, durable review history, Tier 1 inference, hosted Auth/PostgREST and interactive browser acceptance pending.
- Next: US-6.2 Answer-First Content & Schema Generator (with Chunk Test).

## US-6.2: Answer-first content & schema generator (local implementation)
- Extractive source sections from topic brief/existing draft; deterministic sentence partition (150–400 words when feasible), question H2s, 2–3 sentence candidate answer openings, explicit subject, unique heading, contextual reference and evidence/placeholder checks. Preserves normalized source text without generated factual claims or statistics; failed chunks remain visible and block reviewed export.
- 20 topic FAQ templates with supplied verified answers and source references, explicit [DATA NEEDED] gaps, optional real two-option comparison table or user-confirmed N/A. JSON-LD Organization/LocalBusiness/Person/Product/sameAs/FAQPage supplied fields only, strict type and minimum-property validation; incomplete nodes omitted and flagged.
- Exact report HMAC workspace receipt (30-minute expiry), owner/admin/manager factual and original-data attestation, no export with unresolved structural/evidence/schema/comparison gaps. Reviewed escaped Markdown, JSON-LD and source manifest export; no publication, inference, durable review history or raw source persistence. Separate server-only optional signing key.
- 239 automated tests passed (11 new), strict TypeScript, production build and four HTTP smoke checks passed. US-6.1 GitHub Actions CI passed. Chromium binary remains unavailable.
- Actual Tier 2 inference/PII integration, semantic answer relevance and true standalone test, independent fact/original-data and full vocabulary/rich-result verification, live deployment/ranking/citation, durable reviewer workflow, hosted Auth/PostgREST and interactive browser acceptance pending.
- Next: US-6.3 1-to-12 Mother-Content & Video Script Factory.

## US-6.3: Mother-content and video script factory (local implementation)
- Local one-shot SQL template package tied to exact active Business Brain brand release ID/hash/version, brand audience/tone guidance and coarse tone mode. Brief/transcript excerpts, optional actual source timecodes, estimated assembly timeline, default/custom banned phrase checks, held source gaps and conservative private-data screening.
- Exactly 12 distinct draft assets: HRRS YouTube, four looped Reels/Shorts, carousel, community poll, five-frame story sequence, WhatsApp draft, blog intro, CapCut/Premiere estimated editing plan and companion social caption (twelfth because the story lists 11 grouped deliverables). Unique hook, single generated CTA and rationale, source indexes and day offset; supplied factual text preserved.
- Atomic immutable package plus mother anchor and 12 tenant-scoped content_calendar rows, idempotent exact request key, role-qualified RLS, database hash and child integrity check, audited owner/admin/manager review. Approval blocked for gaps, stale brand or tampering. Internal planning only: 11 distribution assets get dates over seven days, edit plan remains undated. No external jobs or publication.
- 251 automated tests passed (12 new), strict TypeScript, production build and four HTTP smoke checks passed. US-6.2 GitHub Actions CI passed. Chromium binary unavailable.
- Tier 2/3 inference, nuanced brand/audience adaptation, semantic source/factual/CTA/hype validation, actual video ingest/sync/render/NLE project generation, central outbound approval/opt-in and scheduling integrations, hosted Auth/PostgREST and browser acceptance remain pending.
- Next: US-6.4 Local SEO, Google Business Profile (GBP) & Review Workflow.

## US-6.4: Local SEO, Google Business Profile and review workflow (local implementation)
- Immutable public business profile versions, optimistic hash, seven-check internal completeness tracker, manual name/address/phone consistency across observed directories (match/mismatch/unknown), storefront or hidden-address service area, ≤750-character description, services, public Q&A, current IST month photo publication dates and supported Google review link.
- Completed-job event produces a neutral opt-in-only review invitation or records a blocked reason; public review rating and predefined topic produce a polite under-80-word reply without raw reviewer text or personal details. No incentives, rating-based solicitation or invented outcomes.
- Atomic immutable event and centralized exact-payload approval entry; idempotent event references, audited tenant-scoped access, owner-only approval/rejection/simulation, no generic approval bypass. No network, external send, reply publication or ranking claims.
- 262 automated tests passed (11 new), strict TypeScript, production build and four HTTP smoke checks passed. US-6.3 GitHub Actions CI passed. Chromium executable still unavailable.
- Actual Google APIs, directory and photo verification, review-link ownership, consent validation and revocation, event/CRM integration, Tier 3 inference, live send-time compliance/freshness checks, hosted Auth/PostgREST and interactive browser acceptance pending. Epic 6 locally implemented, not production accepted.
- Next: US-7.1 Universal Webhook Receiver & Multi-Source Lead CRM.

## US-7.1: Universal webhook receiver and multi-source lead CRM (local implementation)
- Default-disabled Next.js webhook route, per-workspace owner-created 256-bit secret stored only as SHA-256 hash, rotation/revocation and strict source allowlist. Database RPC independently verifies secret, serialized workspace writes, normalized bounded JSON contract for website/Meta/WhatsApp/Razorpay lead events; no native provider trust or payment confirmation.
- India mobile/email normalization, workspace-unique indexes, idempotent source/event ID and exact normalized hash, manual identity conflict alert instead of unsafe merges, immutable attribution and score history. Existing identifiers, first-known attribution per field, consent, stage and eligible assignee preserved on upsert.
- Deterministic HOT/WARM/COLD JSON scores, stable member round-robin, sticky [HUMAN] flags for explicitly supplied anger/refund category, tenant-scoped six-stage visual pipeline, optimistic move, local internal alert and acknowledgement. Alert created atomically with event; interactive client refresh every 15 seconds. No external notifications or outbound actions.
- 274 automated checks passed (12 new), strict TypeScript, production build and five HTTP smoke checks passed. US-6.4 GitHub Actions CI passed. Chromium executable unavailable.
- Actual provider signature adapters/n8n, abuse and rate limits, secure deployment/log redaction, privacy retention/deletion and consent verification, hosted Auth/PostgREST, production concurrency, manual identity resolution, sales roster, Tier 3 inference and live alert delivery within 60 seconds pending. Default disabled; no live data/connection.
- Next: US-7.2 Compliant 7-Touch Omnichannel Follow-Up Drip & AI Front Desk.

## US-7.2: Seven-touch omnichannel follow-up and front desk (local implementation)
- Exactly seven immutable, spaced touch drafts across WhatsApp/email/SMS; categorized template and approval evidence refs, STOP and email unsubscribe placeholder, email-authentication evidence and DLT PE/header/content fields. Owner-only exact hash review in dedicated template review workflow, no provider status/DNS/consent verification or legal compliance certification.
- Explicit three-channel operator-attested consent; single managed sequence per lead, no enrollment after unsubscribed, closed/paid, human flag or prior exit. Transactional due-step simulation with exact approval and current lead exit recheck, one log per touch, no catch-up burst or network delivery.
- Normalized sandbox WhatsApp and Razorpay exit receiver using CRM secret/source allowlist (HTTP disabled default), manual sandbox SMS/email events. Idempotent reply/STOP/payment/anger/refund, immediate local halt and all-channel STOP suppression, sticky [HUMAN] handoff assignment/acknowledgement. Payment event does not mark payment paid. WhatsApp sandbox receipt service-window indicator expires at 24 hours; no freeform sender.
- 288 automated checks passed (14 new), strict TypeScript, production build and five HTTP route smoke checks passed. US-7.1 GitHub Actions CI passed. Chromium executable unavailable.
- Actual provider signature adapters, SMS/email event integration, background dispatch, approved templates/consent freshness, unsubscribe handling, DNS/DLT verification, real AI classification, external human notification, payment reconciliation, hosted Auth/PostgREST, interactive browser and production acceptance remain pending. No live messages/payment operations.
- Next: US-7.3 Razorpay Order-to-Pay-to-CAPI Pipeline.

## US-7.3: Razorpay order-to-pay-to-CAPI (local test implementation)
- Owner-attested registration of existing TEST or synthetic order-backed checkout/payment-link reference, fictional CRM lead and exact amount in paise. Default-disabled raw-body HMAC-SHA256 receiver with independent database verification, private per-workspace test account/secret, bounded payload, account/order/captured status/currency/amount checks and replay/duplicate protection. No live mode.
- Atomic verified test capture marks payment paid/CRM Won, halts managed drip via shared exit, writes immutable event and one invoice/receipt draft plus consent-gated SHA-256 normalized Purchase payload with stable event ID and existing format-checked fbp/fbc only. GST arithmetic from supplied illustrative rate, state codes, half-up paise and exact component totals, not a tax invoice or legal determination. Test payments explicitly separated from legacy.
- Owner-only exact artifact hash rehearsal and consent/opt-out recheck. No actual checkout/order/link creation, tax invoice issuance, receipt delivery or Meta CAPI transmission; capi_sent_at remains null. Source URL/browser UA, pixel/test event code and consent verification pending.
- 301 automated checks passed (13 new), strict TypeScript, production build and five HTTP smoke checks passed. US-7.2 GitHub Actions CI passed. Chromium unavailable.
- Actual Razorpay Test Mode order/checkout/capture, signature/rotation and hosted concurrency, tax validation, settlement/refunds, receipt and conversion delivery workers, hosted Auth/PostgREST, interactive browser, production security and release approval remain pending.
- Next: US-7.4 n8n Workflow & MCP Orchestration Bridge.


## US-7.4, US-8.1 and US-8.2: Automation bridge, citation visibility, business reports
- Four inactive n8n workflow JSON drafts, tenant-scoped local execution/error history, normalized default-disabled bearer-token sandbox error callback with private hash and idempotent event ref, IST Telegram/WhatsApp alert drafts; private owner-only AES-256-GCM connection envelope. No remote trigger, credential retrieval, or automatic delivery. Read-only same-origin authenticated JSON-RPC aggregate tool, not full remote MCP transport.
- One immutable 20–30 buyer-prompt set per workspace, 1–5 tracked competitors, four platform/month observation records, prompt-level explicit brands and target citation, sanitized third-party source URLs and categories, identical retry and conflict detection. Weighted observed-only monthly rates, coverage, line chart and source counts; no actual AI calls or fabricated measurements.
- Immutable daily/monthly SQL-calculated sandbox report snapshots, IST bounds, current hot/due/pending counts, test revenue separated, stored ad/SEO observations, optional operator-supplied GST and GA4 sessions, three action lines and explicit missing data. Browser-print two-page monthly draft layout and JSON export; no automatic cron execution, live revenue or delivery, and no AI narrative inference.
- All four new public tables have RLS and read-only user grants; tenant-scoped composite foreign keys; private credential and callback-key tables inaccessible to users; mutations through role-qualified RPCs with audit. 314 local automated checks passed (13 new), strict TypeScript and production build passed. Six HTTP smoke checks behaved as expected (three pages 200, three unconfigured/disabled APIs 503). Chromium binary unavailable; browser acceptance remains untested. US-7.3 GitHub Actions CI passed.
- **25/25 recovered stories represented by local implementations or rehearsals. Not 25/25 production acceptance.** Production remains NO-GO. Owner-only setup, remaining engineering, staged integration tests and 15 proposed dynamic QA checkpoints are consolidated in [docs/DEPLOYMENT_ACCEPTANCE.md](docs/DEPLOYMENT_ACCEPTANCE.md).

## Phase A, milestone A02a: credential-independent AI transport
- Added server-only OpenAI, Anthropic and Gemini text-generation HTTP adapters, explicit owner-configured model routing, disabled-by-default environment flag, fixed HTTPS hosts, bounded request/response, no redirects/cache/retry/fallback, safe generic errors and strict complete-text extraction. No tools or external actions, no API calls made.
- Internal reviewed-draft seam checks exact prompt SHA-256, provider/model and best-effort PII screening. Existing public API routes remain local preview only. Database-backed review/authorization, budget and usage audit, UI wiring and staged provider acceptance are still pending.
- 331 automated tests passed (17 new), strict TypeScript and production build passed. Latest prior GitHub CI passed. No credentials, provider changes, paid usage or live data.
- [Phase A task tracker](docs/PHASE_A_TRACKER.md) separates 14 independent task categories, local scope, later owner dependencies and release gates. Next: audited external-inference review and authorization path before any provider activation.
