# US-6.1 Technical SEO and AI-crawler audit

## Run the audit
Open an assigned client workspace, then **SEO & AI-crawler Audit**. Owner/admin/manager/editor can prepare an audit. Enter the exact public HTTPS page (no credentials, query, fragment, non-default port or IP address).

- **Snapshot (default):** paste the authorized public raw HTML and robots.txt responses with observed HTTP statuses. A blank, unobserved response is unknown. For the X-Robots-Tag header, provide the observed value or explicitly confirm absence. Do not submit private page snapshots, customer data or credentials.
- **Authorized crawler (disabled by default):** an operator must configure server-only `SEO_CRAWL_TARGETS` as a JSON object keyed by workspace UUID with an array of exact approved public hostnames. No wildcard/all-workspace permission. The crawl first obtains robots.txt as AccelMyBusinessAudit, then retrieves the exact page only when its own crawler directive is allowed. No external requests are made in snapshot mode.
- Optional independently inspected observations: essential content in a JS-disabled browser, Search Console index presence, actual AI citation presence, author/organization identity and evidence. Unknown is the default. Actual observation is a human assertion, not independently verified by the app.
- Optional real-user p75 metrics from CrUX, Search Console or another field source, with measurement date, device and URL/origin scope. LCP/INP are milliseconds; CLS is unitless. Nonexistent/unavailable field data remains unknown. No Lighthouse score is used as a replacement for INP.
- Review the finding list and five prioritized recommendations, four GEO pillar scores and coverage. A score is passed/known checks (rounded percentage), not rank probability, with unknown excluded and coverage shown. A blocked crawler is a policy-review finding, not a requirement to open access. Google-Extended is separately a policy preference and not scored as pass/fail.
- The draft is request-local and shown inside the workspace. Configure a separate 32-byte random hexadecimal server-only `SEO_REVIEW_SIGNING_KEY` to enable reviewed text export. The server signs the exact report hash, workspace and 30-minute expiry. Owner/admin/manager must attest they reviewed the exact report and evidence limitations; export fails closed for stale/tampered/foreign reports, unconfigured keys and unauthorized roles. This is a stateless review, not persistent signed-off audit history. An editor must ask an authorized reviewer to run the audit in their own session. Report is not delivered externally.

## Evidence rules
- HTTP status, robots.txt for Googlebot, OAI-SearchBot, Claude-SearchBot, PerplexityBot and Google-Extended, noindex/none in meta/header, canonical, title, description, H1/H2 and approximate static body text. Static tokenizer excludes scripts, styles, comments, templates, textareas, inline-hidden elements, SVG and head content; it is not a full browser parser or actual CSS layout. The 50-word internal threshold is a screening heuristic, not a Google policy.
- Robots matching supports exact product groups, wildcard fallback, repeated groups, path prefix, wildcard and terminal $, most-specific literal path and allow-on-tie. HTTP 404/410 permits; 200 with an unavailable/non-text/unsupported representation, other statuses, non-ASCII/percent-encoded rule paths or target paths remain unknown. Redirects are not followed. This conservative subset is not a full RFC 9309 or provider implementation.
- JSON-LD: parse script JSON, check object/array/@graph nodes, schema.org context and syntactic @type; basic minimum properties for Organization, LocalBusiness, Person, Product, Article, BlogPosting, WebPage, and FAQPage question/answer structure. Invalid/unsupported/missing/basic-incomplete items are review findings. No full vocabulary, reference resolution, page-content consistency, or rich-result validation.
- Field targets at p75: LCP good ≤2500ms, poor >4000ms; INP good ≤200ms, poor >500ms; CLS good ≤0.1, poor >0.25. Intermediate values require improvement. The source is self-reported; origin-level data does not imply page-specific performance.
- Priority sorting: Critical, Important, Nice-to-have; measured issues before unknowns at equal severity. Maximum five unresolved items, fewer if fewer exist.

## Network and security boundaries
Default HTTPS port only; literal host allowlist per workspace; resolve A records, reject non-public IPv4 answers, pin the checked IPv4 (TLS certificate verification and SNI for the original host); no IPv6, redirects, cookies, credentials, proxy, subresource fetches, scripts or linked-page traversal. One robots request (100KB) and at most one HTML request (500KB), UTF-8 identity response, bounded DNS and request deadlines. Process-local one crawl per workspace per 30 seconds and at most four active crawls. No raw HTML or robots text retained by the app. Access RPC uses workspace membership and audit denials; no direct platform credentials or external inference. Infrastructure logging and global/distributed throttling must be verified before live use.

## References
- [Google robots specification](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) and [robots meta tags](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)
- [OpenAI crawler controls](https://developers.openai.com/api/docs/bots)
- [Anthropic crawler controls](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)
- [Perplexity crawler controls](https://docs.perplexity.ai/docs/resources/perplexity-crawlers)
- [Google-Extended product token](https://developers.google.com/crawling/docs/google-extended)
- [Web Vitals](https://web.dev/articles/vitals)

## Release gate
Local deterministic, mocked crawler and PostgreSQL authorization tests only. Live public network/TLS/DNS acceptance, distributed throttling and egress policy validation, real browser JS-disabled rendering and stylesheet-aware visibility, multi-page/site-wide crawl, CrUX and Search Console integration, full Schema.org and rich-result validation, Tier 1 inference, durable multi-user approval/audit history, hosted Auth/PostgREST and interactive browser acceptance remain pending. No production acceptance claimed.
