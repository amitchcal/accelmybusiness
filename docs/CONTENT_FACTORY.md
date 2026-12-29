# US-6.3 Mother-content and video script factory

## Workflow
Open **Mother-Content Factory** in the client workspace. An owner must first publish a Business Brain release. Owner/admin/manager/editor may prepare a package. The app reads the active release in the database, binds its ID, content hash and version, and captures its brand audience and tone as internal creative guidance. The engine chooses a simple professional, conversational or plain template from explicit tone keywords; it does not infer the client's nuanced style or audience preferences.

Enter a topic, choose a brief or video transcript, optionally paste source text and supply the actual source reference. Authorized public text only: no private identifiers or credentials. Use at least four distinct source excerpts (up to 12, max 65 whitespace-delimited words and 700 characters per excerpt). Longer untimed paragraphs split at sentence boundaries; a long single sentence needs a shorter authorized excerpt. Optional transcript lines: `00:10-00:24 | First excerpt` or `10-24 | First excerpt` (seconds). Ranges must be ordered, non-overlapping, within 24 hours. No inferred source timestamps. A topic-only or incomplete brief still creates 12 internal drafts, but source gaps block approval.

Default hype catalog is tested using normalized whole-word/phrase matching. Enter additional prohibited terms from the approved brand voice (comma-separated, ASCII letters/digits/space/hyphen). Excerpts containing a banned term or explicit placeholder are held as [DATA NEEDED]; the original supplied text remains in the immutable source. If the topic or generated template itself conflicts with the banned terms, the request is rejected, not silently rewritten. This is not a semantic marketing or PII classifier. A conservative database screen rejects obvious email, phone/ID-like digit patterns and labeled secrets; users must remove other identifiers and unsupported facts.

## Twelve deliverables
The specification names 11 distinct asset groups when the five-frame story sequence counts as one. A companion standalone social caption is the twelfth. HRRS is interpreted locally as Hook, Retention, Reward, Segue/CTA (the recovered story does not define the acronym).

1. HRRS YouTube script using supplied excerpts.
2–5. Four Reels/Shorts, each a distinct hook and point, one generated CTA and a loop back to its hook.
6. Six-slide Instagram carousel outline (opening, four source points, closing action).
7. Community poll with four neutral choices, no invented voting outcomes.
8. Five-frame story sequence (hook, three source points, closing action).
9. WhatsApp text draft, never sent.
10. Blog introduction using supplied points.
11. Timestamped CapCut/Premiere **estimated assembly plan** with cumulative seconds at 130 words/minute for hook, excerpts and closing CTA. User-supplied source clip ranges are separately labeled; missing timestamps mean unverified/record new. No actual NLE project, footage, rendering, music or voice-over.
12. Companion social caption.

Every asset has a unique generated hook, one generated CTA and reason, source excerpt indexes (where relevant), and an intended calendar day offset. Public-facing factual text is extractive; no fabricated numeric performance, testimonials, claims or footage. Human review must ensure standalone meaning, no additional CTAs in source excerpts, true factual support, brand/audience fit, original/publication rights, opt-in and channel suitability. The preview is a template draft, not production-ready copy. The long-form script length is driven by supplied excerpts, not an invented target duration.

## Persistence and internal planning
The database generates the package atomically: immutable source and result JSON, active brand ID/hash/version, unique request key, exact package SHA-256, internal mother anchor, and exactly 12 tenant-scoped child rows in `content_calendar` in Draft status. Exact request retry returns the same package; modified retry conflicts. Scope is checked in PostgreSQL; authenticated clients have read-only grants and role-qualified RLS, no direct calendar or package write. The internal calendar hides drafts from client_viewer. List shows the latest 20 packages.

Owner/admin/manager must attest exact package review before approving/rejecting. Approval is blocked with unresolved gaps, stale or changed brand release, mismatched package hash or changed calendar child rows. Rejection is final for that package. A separately invoked internal date-planning operation rechecks approval, exact content, active brand and current database date; start date from today through 365 days ahead. Eleven distribution drafts get proposed dates over seven days; mother anchor and editing plan remain approved without a date. `scheduled` means local planned date only, never queued delivery. State transitions and security audit events are recorded. Approval is package-local, not the central outbound approval queue; actual message sending/publishing would require separate approved action and consent. No external schedule jobs, APIs or providers exist here.

## Release gate
Local deterministic SQL generation, draft persistence, exact version/role/hash checks and internal date planning have been tested in PGlite. Tier 2/3 inference and privacy pipeline integration, automatic nuanced brand voice and audience adaptation, semantic standalone/CTA/hype checks, transcript ingestion and observed footage synchronization, actual CapCut/Premiere project export, external platform previews/publishing/scheduling, opt-in validation, hosted Auth/PostgREST and interactive browser acceptance remain pending. No proof of production readiness.
