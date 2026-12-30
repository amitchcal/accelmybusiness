# AccelMyBusiness: consolidated staging, integration and release plan

## Status and boundaries

All 25 recovered user stories have a local implementation or sandbox rehearsal. This does **not** mean that all production acceptance criteria pass. The final three stories cover inactive n8n drafts, normalized error receipt, read-only aggregate JSON-RPC, manually recorded monthly AI observations, and immutable internal daily/monthly reports. No live integrations, live customer data, credentials or automatic outbound messages were used. The repository specification remains authoritative.

**Safe next release: isolated staging with fictional data. Production remains NO-GO.** Do not activate ad budgets, production payments, outbound messaging, background dispatch, real AI inference or real client imports until engineering and acceptance gates below have been closed.

## 1. Owner actions (GUI, no terminal required)

| Order | Owner action | Where | What to provide or confirm |
|---|---|---|---|
| 1 | Restrict repository visibility | GitHub repository Settings → General → Danger Zone → Change repository visibility | Make private before commercial or sensitive code is added; retain Codex/Vercel access to this repo only. Existing public copies cannot be recalled. |
| 2 | Create isolated staging database | Supabase Dashboard → New project | Region, project name, securely stored database password. Do not share password or service role in chat. |
| 3 | Connect hosting | Vercel Dashboard → Add New → Project → Import Git Repository | Select amitchcal/accelmybusiness, staging project, Next.js defaults, separate preview and production settings. Restrict preview access. |
| 4 | Configure browser-safe connection | Supabase project Connect / API Keys; Vercel Project Settings → Environment Variables | NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for staging only. No service-role key in browser variables. |
| 5 | Approve staging DB migration and test users | Supabase Dashboard SQL Editor / Authentication | Engineer runs ordered repository migrations, verifies RLS, and provisions two agencies and at least two separate accounts plus owner/admin/manager/editor/client_viewer roles. Owner confirms test identities. Do not seed a demo customer with real PII. |
| 6 | Confirm staging auth and hostname | Supabase Authentication URL Configuration | Set exact staging site URL and allowed redirect URLs, configure email verification and test users. Avoid wildcard production URLs. |
| 7 | Approve test deployment | Vercel Deployments / GitHub Actions | Check commit SHA and CI; redeploy staging with intended variables. Verify default-disabled endpoints before enabling anything. |
| 8 | Review test scenarios | Staging app, two independent browser sessions | Owner performs UAT against the acceptance matrix and confirms expected results. No production deployment until signed off. |

The engineer can prepare migrations, variable names, fixtures and tests. Owner-only account creation, billing, role approval, OAuth, secret entry and business/legal verification remain manual. Enter credentials into provider dashboards or approved secret stores only, never in Git, screenshots, chat or copied logs.

## 2. Per-module configuration and acceptance dependencies

| Module / stories | Owner or operator action | Engineering still required before live use |
|---|---|---|
| Governance, economics, approval queue (1.1–1.3) | Confirm roles, workspace ownership, business margin inputs; approve permission matrix | Hosted Auth/PostgREST, concurrent tenant/RLS extraction, audit retention, user lifecycle and release process |
| Business Brain, skill vault and privacy (2.1–2.3) | Supply factual fictional sample evidence, approve brand voice/prompts, decide sensitive-data handling; choose model accounts | Configure and verify server-only model adapters, storage/pgvector and semantic retrieval; real PII classification/deletion; review before external inference |
| Research, STACK, PATH (3.1–3.3) | Supply verified competitor evidence, offer proof and prices, client policy and downstream journey | Validate model outputs/semantic fidelity, lawful research-source collection and hosted review flows |
| Landing pages, microtools, compliance (4.1–4.3) | Approve design, evidence, terms/privacy/refund/consent, tax/checkout rules, test Elementor site | Real Elementor import, hosting/publishing, responsive/accessibility tests, server-side forms, consent and compliance/legal review; no automated publishing |
| Meta, Google Ads and diagnostics (5.1–5.3) | Meta Business/Ads account, Pixel/Dataset test event code, Google Ads account/test access and exports; approve conversion mapping | OAuth/read-only integrations and actual editor imports, attribution validation, approved budget/spend execution gates (not implemented as live actions) |
| SEO/GEO, content, GBP (6.1–6.4) | Verify domains and crawl permission, provide Search Console/GA4/GBP permissions, approved photo/video sources and reply templates | Real crawl/JavaScript/Lighthouse/indexing verification, schema/GBP API validation, 12-asset media production/rendering and publishing/review integrations |
| CRM webhook (7.1) | Supply staging website/provider test accounts, map lead consent and staff assignment | Provider-specific signature adapters, rate limits/retries, consent/revocation validation, data retention, live notifications; enable CRM_WEBHOOK_ENABLED only for staged normalized tests |
| Drip + front desk (7.2) | Official WhatsApp business number and approved templates; Brevo/SES or equivalent, verified SPF/DKIM/DMARC, DLT PE/header/content IDs, opt-in proof and assigned human agent | Real channel dispatch worker, service-window/DLT/consent validation, inbound signature adapters, cancellation concurrency, escalation and opt-out propagation |
| Razorpay + Meta CAPI (7.3) | Create Razorpay **Test Mode** keys and webhook, test orders only; configure test payment verification secrets via secure dashboard; Pixel test account | Checkout/link creation, live order/capture/refund settlement, tax invoice review, receipt and audited CAPI delivery workers; test native webhook signatures and dedupe |
| n8n + MCP (7.4) | Self-hosted n8n test instance, API key, staging callback credential, test Telegram chat/WhatsApp sandbox (no real recipients) | Real trigger/monitor API client, encrypted vault lifecycle/rotation, workflow input and provider nodes, authenticated remote MCP transport, outbox/approval delivery worker, retry/backoff/health tracking |
| AI citation tracking (8.1) | Agree target brand, 1–5 competitors, 20–30 fixed prompts; run observed results in each of four AI platforms or arrange approved API access | Automated provider-specific runs if desired, source classification/URL verification, long-term dataset/versioning, actual cross-platform QA; chat UI vs API results must be distinguished |
| Reports (8.2) | Approve report template, choose actual GST evidence, connect GA4 exports/read access, review client recipients and delivery cadence | Actual data adapters, reliable 9 AM IST job and idempotency/delivery outbox, verified live revenue reconciliation, optional AI narrative with cited facts, print/PDF validation and approval-gated send |

## 3. Final three workflow screens

Open Client workspaces → Automation & Analytics, then choose Automation bridge, AI citations or Business reports.

- **Automation bridge:** export four inactive native-shaped n8n JSON files. Lead-to-WhatsApp and Qualified-Lead-to-CAPI are safe draft preparation stubs; Morning Report has a 09:00 Asia/Kolkata schedule trigger and draft preparation node; Error Monitor includes Error Trigger, sanitized error draft and a disabled HTTP callback with a placeholder staging URL. Import only into an isolated instance. The owner can store an AES-256-GCM encrypted connection envelope if N8N_VAULT_KEY is provided in server settings. The application does not retrieve/use the key for live calls. Simulate a successful workflow and an error; verify a single error log and a Telegram/WhatsApp alert draft, not a sent message.
- Error callback: after owner approval, provision a unique random 32-byte hex token for the test workspace and store only its SHA-256 hash in private.workflow_error_keys (engineer performs this in authorized SQL Editor). Set N8N_ERROR_RECEIVER_ENABLED=true on staging only. Use n8n HTTP Header Auth credential with Authorization Bearer token; replace placeholder host with exact staging hostname and enable the callback node. For each tested workflow configure Error Monitor in its settings. Payload contains exactly ref, workflow and node. Replay with same reference and identical names must be idempotent; different payload conflicts. Verify no raw provider errors, PII or bearer headers in logs. Revoke/rotate token by replacing/deleting DB hash and disable receiver when finished. No automatic Telegram/WhatsApp delivery exists.
- MCP: authenticated same-origin JSON-RPC POST at /api/workspaces/{workspace-id}/mcp accepts initialize, tools/list, tools/call business_summary. This is a limited local read-only endpoint, not a full externally connectable MCP server. Authentication, transport/notification interoperability and external client verification are pending. No write operation is available.
- **AI citations:** save one immutable set. Run every prompt in the chosen platform, record the exact observed tracked brands, target citation flag and third-party URLs/categories. All 20–30 prompt records are required; incomplete observations are rejected. Submit complete results per platform/month. A saved observation is immutable; an identical retry is idempotent. Mention/citation rates use observed prompt count; SOV uses total appearances of tracked brands; no brand appearances means unknown SOV. Coverage is displayed rather than filling missing platform data with zero. Compare like-for-like coverage. Sources are observed, not automatically verified or ranked by quality.
- **Business reports:** generate daily report for previous IST day plus current queue, or select month and enter exactly three planned actions. GST and GA4 AI sessions are separately operator-supplied; absent values remain unknown. Report totals are SQL-derived, test payment revenue is explicitly isolated, and current hot/due/pending queues are not backdated. Print/PDF is a browser print layout with two planned monthly pages; exact physical pagination requires browser validation. No client email or messaging is sent. The morning schedule template does not yet invoke the report API automatically. Operator supplies narrative; no AI narrative call.

## 4. Consolidated 15-point dynamic acceptance checklist

The recovered master prompt names only examples of the 15 checks; below expands these into a concrete proposed acceptance checklist. Local pass is not a hosted production pass.

| # | Acceptance test | Local evidence | Staging / final gate |
|---|---|---|---|
| 1 | Fresh build, dependency install, all migrations | Typecheck, Vitest, production build in current environment | GitHub CI, fresh Supabase migration and Vercel deploy |
| 2 | Two-account extraction across agencies and same-agency unassigned workspace | PGlite tenant RLS, mocked auth, denial audit tests | Real two-account browser, Auth JWT and PostgREST direct query |
| 3 | Role permissions and approval integrity | Role/approval and exact-payload hash checks | All 5 roles, browser, replay/concurrency |
| 4 | Unit economics and GST/paise rounding | Deterministic calculation tests | Verify sample invoices and approved inputs |
| 5 | Business Brain/RAG/privacy source fidelity | Local fixtures and review checks | Actual provider/embedding calls on fictional reviewed material |
| 6 | Research, offer and funnel evidence | Deterministic local drafts and source guards | Owner verifies representative outputs and approved evidence |
| 7 | Landing/microtool export and blocking compliance | Calculator validation and compliance-block tests | Browser forms, Elementor import, no dark-pattern/onward publish bypass |
| 8 | Meta/Google campaign and diagnostics | Plan/export validation and metric math tests | Test Editor imports, read-only data and CAPI/Pixel QA |
| 9 | SEO/GEO/GBP/content | Local audit/schema/asset/review tests | Actual public test site fetch, schema validator, media/GBP checks |
| 10 | Incoming leads, scoring, dedup, routing | Local normalized payload and tenant tests | Provider signed test webhooks, retries, latency, duplicate and staff routing |
| 11 | Drip reply/buy/STOP exit | Local exit and consent/rehearsal tests | Real sandbox incoming events; all channel suppression verified |
| 12 | Razorpay success/failure and Purchase dedup | Local signed test events, tampering/replay and artifact tests | Actual Test Mode orders, failed/tampered events, matched capture and test event receipt |
| 13 | n8n error and MCP | Local failure/dedup/error callback RPC, encryption and read-only route tests | Import/execute n8n tests and remote MCP auth/interoperability; no live alerts until approved |
| 14 | AI citation rates and monthly/daily report | Local prompt/observation, aggregate and snapshot tests | Four-platform observation, real staging cron, exact two-page PDF, GA4, reconciled metrics and optional gated notification |
| 15 | Mobile 375px, accessibility, release security | Responsive layout source and route smoke only | Physical/mobile browser checks, accessibility, security/privacy review, backup/restore and owner UAT approval |

## 5. Security and release order

1. Keep repo private, stage isolated, DB backups enabled. Confirm zero secret leakage in Git history, bundles, logs and screenshots.
2. Apply and validate migrations in chronological order. Validate tenancy using real Auth accounts across agency and client boundaries. Check Supabase advisors and least-privilege grants. Never paste service role into environment variables with NEXT_PUBLIC prefix.
3. Run local/hosted QA with fictional data only. Fix every fail and rerun. If Chromium or hosted credentials are missing, record blocked rather than mark pass.
4. Introduce each provider in test mode with documented scoped configuration, consent, retry/dedup and rollback; confirm delivery is draft-only until explicit review. Verify production workers and transport separately.
5. Run full staging regression and get owner UAT, security/privacy, and applicable tax/compliance approval. Back up database and save final verified Git commit.
6. Promote only the verified build after explicit approval. Keep real payment/ad/message permissions off until individually validated. Rollback plan: stop outbound by revoking/disable tokens and workers, revert deployment to previously verified commit, restore database only through approved tested recovery plan.

No external action is enabled by this checklist alone.
