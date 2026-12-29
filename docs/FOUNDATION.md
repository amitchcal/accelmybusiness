# Foundation release notes

## Scope
The dashboard is a navigable visual foundation only; future module cards are non-interactive by design. No real accounts, customer data, model API keys or outbound connectors are enabled.

## Database boundary
Every business record is scoped by the agency/workspace pair. Composite foreign keys block inconsistent tenant references. Membership is loaded from the database, not user-editable claims. Anonymous roles have no table privileges; authenticated workspace viewers have read-only, non-PII access. Editors can save selected drafts. Sensitive mutations (memberships, approvals, publication, payments, messages, imported metrics) have **no direct client write privileges**; Phase 1+ must implement scoped server actions with explicit authentication and authorization. The private definer helpers are search-path locked and exposed only to authenticated database roles. RLS does not audit every denied SELECT by itself: API-level audit instrumentation is pending.

The local test fixture emulates Supabase auth.uid and uses actual PostgreSQL RLS in PGlite. It is not a hosted Supabase integration test, production advisor run or a substitute for real two-account API tests.

## Environment setup
Only the Supabase URL and publishable key are browser-safe. AI provider credentials and later payment/automation keys remain server-only. Routes must be explicitly configured per tier. Provider adapters are not yet activated; no silent fallback or external execution.

## Economics conventions
AOV and cost inputs are INR, gross margin excludes separately entered fulfillment/gateway/RTO costs. The default 18% uplift on ad spend is a configurable planning assumption, not a determination of tax liability or input credit. MAC is contribution less desired profit, clamped at zero; the break-even ROAS uses the specification's gross-margin-only formula. Real CPA and MER use gross media cost, including the chosen GST assumption. No division-by-zero metric is fabricated. AOV and EMI are deterministic estimates.

## Privacy
The regex scrubber masks recognized patterns and supplied names. Unstructured text may contain additional identifiers or unknown names; mandatory review is retained. No full anonymization guarantee.
