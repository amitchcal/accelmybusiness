# US-6.2 Answer-first content & schema generator

## Workflow
Open an assigned workspace and choose **Answer-first Content & Schema**. Owner/admin/manager/editor can prepare a draft.
1. Enter a topic and one or more source sections. Each contains optional explicit subject and question, supplied plain-text source material, and evidence reference (document, page or evidence ID). Input may be a topic brief or existing page text; short material is deliberately not padded. Maximum 12 sections, 24,000 characters per section, 72,000 total, 800 sentence fragments per section. English question and context tests and Unicode word counts are supported. Do not enter confidential/private source text, credentials or person data without authorization for public use.
2. The local engine preserves supplied sentence order and normalized whitespace, partitions long sources into 150–400-word groups if a feasible partition exists (target about 240 words), and uses the first two complete sentences as the candidate answer; a third is included when needed for explicit subject mention. It suggests question headings based on the subject where no heading is supplied. Long individual sentences, short/incomplete partitions and contextual opening gaps are not rewritten or invented.
3. Review 20 deterministic topic-question prompts. Supply a verified answer and source reference for each. Blank or placeholder values become `[DATA NEEDED]` rather than generated answers; unsupported questions may have a user-supplied, evidenced explanation of why they do not apply. Compare two actual options with supplied criteria, values and source references, or explicitly mark the comparison not applicable.
4. Add up to five verified entities (Organization, LocalBusiness, Person, Product) and optionally FAQPage. Supply public links and exact values; no lookup is made. Organization/LocalBusiness/Person accept sameAs; LocalBusiness requires actual street, locality and country; Person may include jobTitle; Product may include sku/brand. Other fields are limited to name, description, URL and image URL. No inferred prices, ratings, reviews, availability, addresses or identity. Selected minimum properties and exact type fields are validated; incomplete nodes are omitted and surfaced as gaps. FAQPage includes only supplied complete answers that also appear in the page draft. Generic FAQ prompts are not keyword research, and not a promise of Google FAQ rich-result eligibility.
5. Generate a draft and inspect per-section tests, FAQ gaps, comparison and JSON-LD. Source text is not paraphrased by a model and source references are not independently checked. Correct the input and rerun if the proposed heading, opening or other fields are unsuitable.

## Standalone Chunk Test
Each generated section must have a question-phrased, unique heading; 150–400 Unicode-counted words of source; two or three complete declarative opening sentences; the explicit subject in the opening; no initial vague pronoun/conjunction or explicit cross-section reference detected; a non-placeholder source reference; and no unresolved source placeholders. Sentence boundaries use Intl.Segmenter (English). If no valid length partition exists the engine preserves all text in a best-effort draft and flags the affected section. These are deterministic structural heuristics, not semantic entailment or a guarantee that the answer is correct, truly standalone, or ranked/cited by AI.

## Review and export
Set a separate server-only `GEO_REVIEW_SIGNING_KEY` to a random 32-byte hexadecimal value. Until configured, review/export are disabled. Server signs the exact report hash, workspace and 30-minute expiry. Owner/admin/manager must explicitly attest (1) factual accuracy, answer relevance and sources and (2) original data, rights and schema matching visible content. No export if any section fails, any of 20 FAQ answers lacks evidence, comparison is unknown/incomplete, schema has unresolved fields, key is absent, role is insufficient or receipt is stale/tampered/foreign. The gate is an application export guard, not prevention of manually copying a visible draft. The review is stateless, not durable multi-user approval; an editor must ask an authorized reviewer to run in their own session.
- `geo-content.md`: escaped source content, question H2s, answer-first opening, support, optional comparison table and 20 visible FAQs. No raw HTML markup from user text.
- `geo-schema.json`: valid JSON representation of locally validated subset of JSON-LD, special HTML-sensitive characters escaped as Unicode sequences; this is not a publish integration.
- `geo-evidence-manifest.json`: source references, exact normalized input SHA-256 fingerprint, review timestamp and explicit limitations.

No client delivery, publish API, raw-source persistence, external inference or outside data requests occur. Do not confuse the recorded reviewer attestation with independent fact verification.

## References
- [Google general structured data guidelines](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)
- [Organization structured data](https://developers.google.com/search/docs/appearance/structured-data/organization)
- [Product structured data](https://developers.google.com/search/docs/appearance/structured-data/product)
- [FAQ rich-result changes](https://developers.google.com/search/blog/2023/08/howto-faq-changes)
- [Schema.org](https://schema.org/)

## Release gate
Local deterministic generation, structural tests, scoped PostgreSQL access and signed export tests only. Actual Tier 2 provider inference and privacy review adapter, semantic question-answer matching, independent factual/source and original-data checks, full Schema.org vocabulary/Google rich-result validation, content deployment and visibility test, durable reviewer workflow, real hosted Auth/PostgREST and interactive browser testing are pending. No ranking/citation or production readiness claims.
