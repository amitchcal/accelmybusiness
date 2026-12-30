# US-6.4 Local SEO, Google Business Profile and review workflow

**Local simulation only.** Open Client workspaces → Local SEO & Reviews.

## Profile evidence
- Save an explicitly public, authorized storefront or hidden-address service-area business profile. The public phone uses E.164. Description is optional but capped at 750 characters; URLs and HTML are rejected.
- Input services and public Q&A, manually observed directory NAP records, and unique calendar dates of published photographs. No photo files, customer details or Google credentials are needed.
- Seven internal completion checks cover public NAP, description, services, Q&A, current IST month photo activity, supported review link, and directory consistency. Case and whitespace normalization is deliberately conservative; missing directory fields are unknown, not matches. This is not Google's completeness score, independent directory verification or a ranking prediction.
- Copy the official review link from the business profile. Supported formats are https://g.page/r/ID/review, https://g.page/ID/review, and https://search.google.com/local/writereview?placeid=ID. A syntactically valid link is not proof of business ownership or destination accuracy.

## Events and approval
- Record a completed-job reference, explicit customer opt-in and opaque consent evidence reference. A missing opt-in or supported link creates a blocked event, no draft or approval. The reference must be verified by the operator; no customer address, recipient or raw consent record is stored. One neutral invitation for all eligible jobs, with no incentives or rating-based gating.
- Record a public review reference, 1–5 rating and optional predefined subject category. The local reply template is short, polite and does not reproduce customer text or names, invent resolutions, or offer promotions.
- Both eligible event kinds create an exact hashed, immutable approval envelope atomically, with an opaque event reference and originating profile hash. Only the workspace owner may approve, reject or simulate execution; the generic manual approval API cannot create GBP action types. Simulation writes a receipt only.
- Profile versions and events are immutable, tenant-scoped and audited. Repeated identical event reference is idempotent for the same actor; conflicting duplicates are rejected. A previously blocked event cannot be silently changed or reissued. Changes require a later reviewed workflow, not a repeat under a fabricated reference.
- Current score evaluated at read time; profile writes use optimistic version hash. The event history shows current approval status.

## Verification still required
Actual GBP OAuth/API, link ownership, independent NAP observations and photo verification, customer consent evidence verification/revocation, job/CRM automation, Tier 3 inference, outbound provider and approved payload/consent/profile freshness enforcement at send time, hosted Auth/PostgREST, interactive browser and end-to-end production acceptance remain pending. Do not use actual customer data until the hosted security gates pass.

Official Google help: [Edit your Business Profile](https://support.google.com/business/answer/3039617), [Create a review link](https://support.google.com/business/answer/16816815), [Tips for reviews and replies](https://support.google.com/business/answer/3474122).
