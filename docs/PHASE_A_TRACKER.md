# Phase A: credential-independent engineering backlog

Owner direction: complete one scoped milestone at a time, verify regression and document remaining work. No credential entry, provider activation, paid calls, real customer data, live sends or production deployments are authorized in this phase. All work is on fictional data or mocked transports. Existing 25 stories are represented by local implementations/sandbox rehearsals; production acceptance remains outstanding.

| ID | Task from owner-approved independent list | Status | Dependency / next deliverable |
|---|---|---|---|
| A01 | Complete pending backend and API integration code | In progress | A02/A03/A04/A05 and database-backed audited provider review path; hosted end-to-end tests later |
| A02 | Develop live provider adapters | AI transport implementation complete locally; remaining providers pending | OpenAI, Anthropic, Gemini text-only adapters implemented with mocked regression; no live calls; CRM, email/SMS/WhatsApp, CAPI, GBP, Google Ads and analytics adapters remain; provider-specific live testing needs owner access |
| A03 | Develop background processing and messaging workers | Pending, can start | Durable queue, leases/retries, consent and approval recheck; no dispatch without approved live testing |
| A04 | Develop automated scheduling and error recovery | Pending, can start after A03 | IST daily execution, idempotent schedule slots, recovery; hosted cron/worker requires staging |
| A05 | Complete n8n orchestration and MCP integration | Pending, can start | Credential-envelope access and scoped HTTP adapter; full protocol/auth verification and n8n runtime require staging instance |
| A06 | Prepare database migrations, schemas and security policies | Pending incremental, can start | Extend migrations/RLS for A01–A05; hosted DB migration depends on staging project |
| A07 | Prepare fictional data and end-to-end test scripts | Pending, can start | Expand fixtures and scenario scripts as new features land; browser/hosted E2E requires environment |
| A08 | Ensure mobile responsiveness and browser compatibility | Pending / partially blocked | Source/layout audit can start; actual interactive Chromium and device acceptance need available browser |
| A09 | Perform application security and multi-tenant isolation testing | Pending incremental, can start | Local RLS and API regression per milestone; hosted two-account Auth/PostgREST, secret/transport/security review later |
| A10 | Perform performance and regression testing | In progress | Full local regression on each milestone; realistic hosted load testing needs staging and test limits |
| A11 | Fix defects identified during testing | Ongoing | Address findings per milestone, track after staging |
| A12 | Maintain GitHub version control and backups | Ongoing | Verify each scoped milestone on remote main; GitHub CI; owner can restrict public repo before commercial deployment |
| A13 | Prepare installation and user manuals | Pending, can start | Update integration setup and operator handbook after workflows stabilize |
| A14 | Prepare deployment, monitoring and rollback procedures | Pending, can start | Staging runbook and failure rehearsal; real deployment, alerting and recovery tests require hosting |

## Milestone A02a: AI provider transport

- **Implemented locally:** OpenAI Responses API, Claude Messages API (version header 2026-10-21), Gemini GenerateContent API; model IDs remain explicitly owner-configured. No model recommendation or automatic provider fallback.
- Direct HTTPS fixed hosts, header-only credentials, no tools, no redirects, no automatic retries, no caching, bounded UTF-8 input/output, 45-second abort deadline, 4,096 output-token request cap, generic sanitized errors. OpenAI request sets `store:false`; this is not an assurance of zero retention by any provider. Reasoning is excluded from successful text drafts, incomplete/refused/non-text responses rejected.
- Global `AI_EXTERNAL_INFERENCE_ENABLED=false` by default. Server-only seam checks exact prompt hash, reviewed provider/model and best-effort PII screen before selecting configured adapter. Existing local skill/Brain/other UI APIs continue to be sandbox only; **no endpoint invokes the new seam**.
- **Pending engineering:** persistent tenant-scoped immutable one-time external-inference review record, route binding, authorization and replay protection; cost budgets/rate limits/usage records and audit, secure data retention settings; approved result storage and UI wiring. Do not enable external inference solely by setting the flag.
- **Owner-dependent later:** approve provider accounts, configured model IDs, scoped API keys/budget, privacy/data retention review, allowed staging test and provider-specific acceptance. Do not paste keys in chat or Git.
- No provider network calls, real data, subscriptions, billing changes or live dispatch were made.

Implementation references (official provider documentation): [OpenAI API quickstart](https://platform.openai.com/overview), [Claude Messages API](https://platform.claude.com/docs/en/api/messages/create), [Claude API versioning](https://platform.claude.com/docs/en/api/versioning), [Gemini GenerateContent](https://ai.google.dev/api/generate-content).

## Execution order

1. AI transports (A02a), followed by database-backed reviewed inference and server API (A01/A06), then staged credential verification only after approval.
2. Build durable outbox and scheduling semantics (A03/A04/A06); mock channel transports and exit rechecks.
3. n8n connection/orchestration and read-only MCP protocol hardening (A05); test without keys.
4. Additional provider adapters, fixtures, local and hosted tests (A02/A07/A08/A09/A10).
5. Runbook, fixes, release preparation (A11/A13/A14); owner-involved work remains separate in [DEPLOYMENT_ACCEPTANCE.md](DEPLOYMENT_ACCEPTANCE.md).

The tracker remains a development checklist, not an assurance of live readiness.

Local verification: 331/331 automated tests (17 new), 27 test files, TypeScript and optimized production build passed. Provider transport tests used simulated responses only; actual provider compatibility is unverified until staged credential tests.
