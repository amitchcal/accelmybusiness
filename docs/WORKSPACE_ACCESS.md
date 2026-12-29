# US-1.1 workspace access

## API contract
The signed-in user is verified by Supabase Auth getUser. Only the public connection key is used, never the service-role key. The database derives permissions from workspace_members. All API responses are non-cacheable. Mutations require an exact same-origin request.

| Route | Method | Action |
|---|---|---|
| /api/auth/session | POST | Sign in with existing email/password |
| /api/auth/session | DELETE | Sign out of the current session |
| /api/workspaces | GET | List the caller's assigned workspaces |
| /api/workspaces/:id | GET | Retrieve an assigned workspace |
| /api/workspaces/:id | PATCH | Rename if owner or admin; body contains only name |

The UI is available at /workspaces. It intentionally does not register users, invite members, assign roles or create workspaces. Provision test accounts and their memberships using a trusted administrator in a dedicated sandbox. Never use real client data for acceptance testing.

## Database and audit
Apply the foundation and workspace access migrations in order, in an authorized nonproduction Supabase project. Use the public connection values in .env.example and never commit the populated file. Audit events are visible only through a trusted database administrator, not the browser. The private workspace_access_denials table records verified user ID, attempted workspace ID, operation and time; unknown and inaccessible IDs both return zero rows and generate the same audit shape. The table is separate from tenant-visible security_audit_events to avoid revealing another workspace's existence. Audit failures fail the RPC instead of silently ignoring them.

Direct queries outside the instrumented RPCs still encounter RLS. PostgreSQL RLS does not intrinsically log each filtered row; every new application domain endpoint must implement a comparable audited-denial contract. Hosted rate limiting, audit retention monitoring, credential provisioning, email verification and session behavior must be verified before production.

## Hosted acceptance checklist (pending)
- Provision two fictional agencies, separate users and one five-role workspace; apply migrations and confirm least-privilege grants.
- Sign in as both users separately using the UI, verify listing and direct API IDs, and confirm cross-agency and unassigned same-agency reads and writes are indistinguishable from a nonexistent ID.
- Query private.workspace_access_denials as trusted database administrator; match actor ID, target ID, operation and timestamp.
- Verify the client cannot query or modify audit rows, memberships, roles or tenant IDs.
- Verify cookies, expiration, logout, same-origin mutation and non-cacheable responses using the hosted deployment URL.
- Verify no real ad credentials or external integrations are used. No production release until the hosted gate passes.
