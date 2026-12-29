# AccelMyBusiness engineering rules

The source specification is docs/recovery/AccelYourBusiness_User_Stories_and_Master_Build_Prompt.txt. The repository name is AccelMyBusiness; the recovered product specification uses AccelYourBusiness.

## Stack and structure
- Next.js App Router, strict TypeScript, Tailwind CSS, shadcn-style components, Lucide and Recharts.
- Supabase PostgreSQL with pgvector, Auth and Storage; database authorization is authoritative.
- app/ UI and route handlers; components/ UI; lib/ domain and server logic; supabase/migrations/ database; tests/ acceptance and unit checks.
- Phase 0 is foundation only. Never claim subsequent stories complete without verified acceptance criteria.

## Security and workflow
- Every exposed table has RLS, explicit least-privilege grants and tenant-scoped composite foreign keys.
- Never trust client-provided tenant IDs or JWT user metadata. Verify membership in the database.
- Privileged operations, credentials, AI calls, payments and webhooks are server-only. No secrets in NEXT_PUBLIC variables or Git.
- No inferred testimonials, unverified facts or automatic outbound/spending actions. Require human approval and immutable reviewed payload hashes.
- PII redaction is defense in depth, not guaranteed anonymization. Reject unclassified uploads and require review before external inference.
- Use pure tested deterministic business math, paise integers where persisted, no LLM calculations.
- Keep live integrations disabled until the owner approves configuration and tests. No real data in demos.
- Run typecheck, unit tests and build; update PROGRESS.md; commit and verify remote changes after each scoped milestone.
