# AccelMyBusiness

AI Digital Marketing & Growth Agency Operating System (original specification name: AccelYourBusiness).

## Recovery and development status

The recovered specification contains 25 stories in eight epics. No previous source code was found. The repository contains the locally tested foundation and initial US-1.1 workspace isolation, US-1.2 unit economics and US-1.3 human approval queue (simulation-only), and US-2.1 versioned Business Brain (local lexical retrieval), US-2.2 Prompt & Skill Vault (local preview), US-2.3 privacy review (simulation-only), US-3.1 DEPTH research (local evidence packet), US-3.2 STACK Offer Studio (internal review), US-3.3 PATH Funnel Studio (planning only), US-4.1 Landing Page Studio (inert drafts), US-4.2 Micro-Tool Studio (verified local embed export), US-4.3 Compliance Auditor (internal preflight), US-5.1 Meta Campaign Studio (planning and centralized review), US-5.2 Google Ads Studio (draft planning and gated CSV export), US-5.3 Funnel Diagnostics (local CSV evidence and tracking QA), US-6.1 SEO/GEO Audit (single-page evidence and gated report), US-6.2 Answer-first Content (extractive drafts and gated Markdown/JSON-LD export), US-6.3 Mother-Content Factory (12 durable local drafts and internal date planning), US-6.4 Local SEO & Reviews (manual GBP evidence and owner-gated review drafts), US-7.1 Lead CRM (normalized sandbox webhook and internal alerts), US-7.2 Follow-up & Front Desk (owner-reviewed seven-touch sandbox sequence and exit gates), and US-7.3 Test Payments & CAPI (signed capture reconciliation and reviewable test drafts) implementations, not a production system.

- [Complete story vault](docs/recovery/AccelYourBusiness_User_Stories_and_Master_Build_Prompt.txt)
- [Recovery provenance](docs/recovery/README_Recovery_Handoff.md)
- [Workspace access and hosted acceptance checklist](docs/WORKSPACE_ACCESS.md)
- [Unit economics calculator and acceptance checklist](docs/UNIT_ECONOMICS.md)
- [Human approval queue and execution gate](docs/APPROVAL_QUEUE.md)
- [Four-organ Business Brain and retrieval](docs/BUSINESS_BRAIN.md)
- [Five-layer Prompt & Skill Vault](docs/SKILL_VAULT.md)
- [Privacy review and PII masking](docs/PRIVACY_REVIEW.md)
- [DEPTH research and source verification](docs/DEPTH_RESEARCH.md)
- [STACK offer builder and review gate](docs/STACK_OFFER.md)
- [PATH funnel blueprint and AOV scenario](docs/PATH_FUNNEL.md)
- [Landing page generator and launch gate](docs/LANDING_STUDIO.md)
- [Micro-tool rules and hand-verification gate](docs/MICRO_TOOLS.md)
- [India compliance auditor and launch prerequisite](docs/COMPLIANCE_AUDITOR.md)
- [Meta campaign and creative studio](docs/META_STUDIO.md)
- [Google Search, PMax and negative keyword studio](docs/GOOGLE_ADS_STUDIO.md)
- [Tracking QA and funnel leak diagnostics](docs/DIAGNOSTICS.md)
- [Technical SEO and AI-crawler audit](docs/SEO_AUDIT.md)
- [Answer-first content and schema generator](docs/GEO_CONTENT.md)
- [Mother-content and video script factory](docs/CONTENT_FACTORY.md)
- [Local SEO, GBP and review workflow](docs/GBP_REVIEWS.md)
- [Lead CRM and normalized webhook](docs/LEAD_CRM.md)
- [Seven-touch drip and front desk](docs/DRIP_FRONTDESK.md)
- [Test payment reconciliation and conversion rehearsal](docs/PAYMENT_PIPELINE.md)
- [Progress and release gates](PROGRESS.md)
- [Foundation architecture and limitations](docs/FOUNDATION.md)

## Developer checks
Node 24 recommended. Run `npm ci`, `npm run check`, then `npm run dev`. The initial local preview is at http://localhost:3000. No credentials are required for the foundation preview. Configure authorized sandbox services using the template in `.env.example`; never commit actual secrets.

## Development protocol

- GitHub is the durable source of truth. Commit scoped changes after each verified story or phase.
- Preserve the recovered document and maintain PROGRESS.md and CLAUDE.md.
- All 25 stories remain pending until their complete acceptance criteria pass.
- Do not connect live accounts, send messages, publish advertisements or change budgets without the owner's required approval.

## Staging and release

See [consolidated deployment and acceptance plan](docs/DEPLOYMENT_ACCEPTANCE.md) for all 25 local story implementations, owner configuration, engineering gaps, and staging/production gates. No live integrations are active.

## Phase A engineering backlog

See [Phase A task tracker](docs/PHASE_A_TRACKER.md) for independent milestones, blocked tasks and release gates. AI transport code is locally tested but not activated; no existing route sends data to a model provider.
