# US-4.2: interactive micro-tool studio

## Strict rule blueprint

Choose a title and one of five versioned, enumerated INPUT → RULE → OUTPUT templates; package/quiz have configurable increasing lower and upper thresholds. No expression editor, eval, arbitrary script, custom data source, provider calls or visitor tracking. Input fields have explicit units, integer ranges and precision.

- EMI: principal in integer paise (1–5,000,000,000), annual interest in basis points (0–10,000), installments 1–360 months. Fixed monthly nominal rate r = annualRate / 120000; payment = P × r × (1+r)^n / ((1+r)^n − 1). For zero rate use P/n. Integer BigInt rational powers and exact final rounding; fees, variable rates, taxes, payment date and lender rounding are excluded. Illustrative estimate, not a loan recommendation.
- ROI scenario: positive cost and nonnegative revenue in paise; (revenue − cost) × 10000 / cost yields signed basis points, not a prediction. No taxes, financing or risk adjustment. User-supplied gross scenario values.
- Fee: amount × rate / 10000 + fixed fee, integer paise; no unentered taxes or fees.
- Package selector: budget below low → Entry, low ≤ budget < high → Standard, budget ≥ high → Premium. User-defined budget bands only, not proof of need or suitability.
- Quiz: three 0–4 numeric self-ratings (clarity of need, readiness, clarity of project scope) summed, compared against user-defined increasing integer thresholds 1–12, band 1 Explore, 2 Evaluate, 3 Ready to discuss. No automated eligibility determination or sensitive attributes.

Currency/percentage UI accepts up to two decimals; counts are whole numbers. Money and ROI outputs use exact rational rounding to nearest integer, half away from zero (paise/basis points). Band codes 1, 2, 3 are categorical. Visitor calculation inputs/results are in memory only and never sent to server. A local React preview is available before review.

## Three-case verification

Every create computes exactly three canonical cases independently in PostgreSQL and matches them with the TypeScript rule engine before the UI exposes verification. EMI: zero interest, fixed-rate standard example, single installment. ROI: break-even, positive and negative. Fee: zero, rate + fixed, half-paise tie. Package and quiz: low−1, low and high threshold. Each case includes canonical numeric inputs, expected output, displayed units and arithmetic trace from the exact version.

Owner/admin/manager must independently calculate/type all three canonical integer results (paise, basis points or band code) and acknowledge hand review. SQL checks exact results, version hash, recalculated test cases and pending state; incorrect results do not alter state. One terminal verify/reject decision per version. A human assertion is not proof of an independent calculation or compliance. Create a new version for edits.

micro_tool_versions has tenant/workspace composite keys, RLS, no direct authenticated writes, an immutable rule/cases snapshot and SHA-256, reviewer metadata and single terminal decision. Owner/admin/manager/editor can read/create; reviewer roles only decide. No client-provided expected cases or calculated results other than review entries. Metadata-only audit for creation, verified/rejected decision and authorized export, plus denied workspace/resource audit.

## Embed export

Only exact verified versions can request local export. The SQL RPC rechecks the hash, stored cases and manual results, then the API also compares cases to the independently implemented TypeScript rules and verifies the state. Returns standalone responsive HTML plus a sandboxed iframe srcdoc snippet with a fixed versioned JavaScript runtime. The exported runtime is tested against the TypeScript engine via Node VM and additional edge vectors; local visitor values are validated in-browser. Dynamic title/config is escaped, CSP denies external connections and assets, no form/network/storage/lead PII or script supplied by a builder. The iframe allows scripts only, not same-origin. The host must allow srcdoc inline scripts; actual target-host integration needs testing. Standalone HTML is also provided. Export authorization is not publication authorization; no live deployment is performed.

## Deferred acceptance

Tier 1 AI, arbitrary user-programmed logic, actual browser/host embed tests, hosted Auth/PostgREST acceptance, lead capture/scoring pipeline integration, real-world lender/fee/legal validations and live publication are deferred. The three-case check is a useful minimum, not exhaustive correctness or compliance certification. Local Chromium binary remains unavailable; use the documented hosted acceptance plan before releasing.
