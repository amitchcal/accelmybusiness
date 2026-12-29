# US-1.2 unit economics calculator

## Scope
Open a signed-in client's workspace, then Unit economics. The user supplies a campaign/scenario label and the economics inputs. There is no real ad account connection. Preview the numbers, save an immutable snapshot, and reload earlier inputs from the latest 100 entries; changing a previous scenario and saving creates a new snapshot. Read access follows workspace membership. Owners, admins and managers may save; editors and client viewers may preview and read only.

## Deterministic math v1
Canonical monetary amounts use integer paise (maximum ₹5 crore per input), percentages use integer basis points, and customers are whole numbers. TypeScript preview uses BigInt intermediate math, SQL uses exact numeric arithmetic and recomputes all results when saving. Money is half-up rounded to a paise, ratios to six decimal places. A zero denominator gives null, rendered as unavailable. Lifetime gross profit is optional.

- GST-inclusive media expense = round(net monthly media expense × 1.18).
- Contribution = AOV × (gross margin − gateway fee %) − fulfillment cost − expected RTO cost − target profit per customer.
- MAC = round(max(0, contribution)). Negative contribution also flags an unprofitable offer.
- Net media CPA limit = MAC / 1.18; net lead cost limit = MAC × close rate / 1.18.
- Specification's break-even ROAS = 1 / gross margin fraction (gross-margin-only, not the full contribution break-even).
- Real CPA = round(GST-inclusive media expense / acquired customers).
- MER = monthly revenue / GST-inclusive media expense.
- LTV:CAC = expected lifetime gross profit × acquired customers / GST-inclusive media expense.
- Red CPA alert compares the rounded real CPA with rounded MAC. Missing customer counts (zero) give no CPA rather than a fabricated result.

The fixed 18% ad GST uplift is a planning assumption required by the specification, not a tax conclusion or ITC eligibility determination. Revenue, expense and customer count must refer to the same period. Gateway, fulfillment and RTO must not already be included in the margin. These are estimates, not a profit guarantee.

## API and persistence
GET/POST /api/workspaces/:id/economics. POST only accepts the twelve canonical input fields, not results or actor/agency IDs. Results and actor are computed in the database; no direct mutation privileges exist. Writes use a bounded security-definer RPC that locks and verifies the authenticated user's workspace membership and derives the agency from the membership. Reads use RLS under the authenticated invoker. Denied valid workspace IDs are logged to private.workspace_access_denials, including absent IDs. Legacy unit_economics decimal columns are projections for compatibility; input_json/result_json are the canonical v1 snapshot.

A manual campaign name does not reference an imported ad campaign. Actual campaign tracking and automated evaluation against saved economics are contingent on the paid acquisition stories. No spending actions are supported.

## Local verification
48 automated tests, production build, strict typecheck and HTTP smoke checks passed. A browser interaction smoke script is provided (mock API only); the current executor lacks an installed Chromium executable. Run it against a local production server on port 3088 with Python Playwright and a usable Chromium installation (set CHROMIUM_PATH if needed). The script has not yet passed.

## Hosted acceptance (pending)
Apply migrations in a dedicated authorized Supabase sandbox only; provision test accounts. Verify authenticated GET/POST, role restrictions, audit events, persisted history, red flags, session expiry, and isolation against cross-tenant URL and payload manipulation. Local SQL tests model Supabase auth; actual PostgREST/Auth and end-to-end hosted UI verification remain pending.
