# US-1.3 centralized human approval queue

## User workflow
Open Approval queue from Governance or Client workspaces. The central view shows the latest 200 eligible requests (pending first), filtered by workspace and status. Editors, managers, admins and owners can submit a proposed action; only owners, admins and managers may approve, reject or simulate. Client viewers cannot access the queue. The owner is included as an authorized privileged reviewer. A solo owner can review their own request; separation-of-duties is not mandated by the recovered story.

The form supports five high-risk action kinds: email broadcast, WhatsApp broadcast, ad publishing, budget change and landing page deployment. An opaque target reference and exact before/after values form the proposed action. Budget values are integer INR paise. Do not enter real customer contacts, credentials or secrets. The before/after preview is generated in the database, displayed as plain text (not executable HTML), and bound into the SHA-256 hash along with the exact action and JSON payload. The UI requires the reviewer to explicitly acknowledge the reviewed payload before applying the decision. The server checks role, state and the expected hash, not a client-side assertion of authority.

## State machine
pending -> approved -> simulated
pending -> rejected

A request can never enter approved or simulated through submission. Rejected and simulated are terminal. The v1 queue does not permit a live "executed" state. An atomic database transaction verifies a locked membership row, locks the approval row, recomputes the hash and checks the expected state before saving a decision. A stable request UUID provides idempotency for same-actor same-payload submission retries; a changed payload requires a new request. Immutable envelopes and review data are guarded by a database trigger; ordinary authenticated users cannot mutate the underlying table. Legacy unsigned fixture rows are not shown or actionable.

## API for future agents/workflows
- GET /api/approvals: centralized list for caller's eligible workspaces.
- GET /api/workspaces/:id/approvals: scoped list.
- POST /api/workspaces/:id/approvals: submit exactly requestKey (UUID), requiresApproval (true), actionType (one of five known kinds), and payload (targetRef, before, after).
- PATCH /api/workspaces/:id/approvals/:approvalId: operation ("approve", "reject", "simulate"), expectedHash (64 lowercase hex characters).
- All requests require an authenticated user and active membership, mutations require same origin; responses are non-cacheable. Valid unauthorized or unknown target IDs get generic 404, stale hashes/conflicting submissions get 409. Unknown/nonconforming payloads fail closed.

Future AI agents and n8n/workers must route high-risk proposals via this verified gate. They do not receive approval authority, service credentials, or a bypass around human review. These adapters are not yet implemented. The manual staging UI/API demonstrate the proposal-to-review contract in this milestone.

## Audit and execution
Every successful submission, approval/rejection and simulation records actor UUID, database timestamp, workspace and approval ID, and the reviewed payload hash in security_audit_events. Denied workspace or item access is recorded in private.workspace_access_denials without exposing another tenant. Retries do not duplicate submission events and a replay cannot repeat a simulation. The explicit simulation step writes a local deterministic receipt only. It never calls any external API, sends email/WhatsApp, publishes an ad or page, or changes a budget. A future actual executor needs explicit owner authorization, credentials, idempotent external calls, delivery and reconciliation controls, and a separate release gate. No such live capability is included.

## Acceptance
Local tests verify role checks, workspace isolation, payload integrity, strict input parsing, required human decision, immutable snapshots, rejection, audit and replay protection with PostgreSQL under PGlite and mocked Auth. Hosted Supabase Auth/PostgREST verification, actual human browser flows and a real workflow-to-approval adapter remain pending. The local executor previously lacked Chromium; browser interactions are not represented as passed.
