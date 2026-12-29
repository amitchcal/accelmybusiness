# US-2.3: Privacy review gate

## Local workflow

Authenticated workspace owners, admins, managers and editors can open the privacy page, choose CSV, WhatsApp, transcript, free text or skill prompt, supply known names and preview the masked content. CSV supports quoted fields and multiline cells, bounded to 100 columns, 1,000 data rows and 256 KiB UTF-8. Unsupported binary spreadsheets must first be exported to CSV. Known names and recognized name fields/speakers receive request-local C001-style aliases. Sensitive CSV columns are masked in full; regexes cover common free-text financial, contact and credential patterns. Reviewers must inspect the exact masked preview and explicitly acknowledge checking residual identifiers before approval. Reject and one-time simulation are also available.

Only the authenticated actor's workspace-scoped receipt metadata is persisted, including SHA-256 of the exact masked UTF-8 text, redaction count, source type, state and times. Raw input, alias mapping and masked document are not persisted by the app. Preview and review signatures bind the actor, workspace, receipt ID, text hash and action; the database verifies the signature and state transition. Receipts expire 30 minutes after creation. Direct browser RPCs cannot mint valid signatures. A second deterministic scan and exact hash match are required on approval and simulation. Access denials and review transitions are audited without document content.

## Sandbox setup and acceptance

Apply the migration in an authorized sandbox after earlier migrations. Generate a cryptographically random 32-byte secret in a secure administrator environment. Set its 64-character hex representation in the server-only PII_REVIEW_SIGNING_KEY environment variable, and provision the identical bytes in private.privacy_signing_key using a parameterized administrator-only insertion (singleton=true). Never put the key in Git, client configuration, shell history, logs or screenshots. No key is embedded in migration or production configuration. The fixture key is strictly test-only. Missing or mismatched keys fail closed.

Confirm with authorized test users: masked preview, receipt history, hash mismatch rejection, expired/rejected/duplicate simulation rejection, cross-workspace isolation, role restrictions and metadata-only audit. Verify hosted Auth/PostgREST, browser behavior, and infrastructure request/response logging and retention before real data. Ensure any future provider adapter integrates this gate and cannot bypass it.

## Boundaries

Deterministic masking is not guaranteed anonymization. Unknown or unusual names, identifiers, formats and contextual re-identification may remain; manual review is mandatory. There is no external model dispatch, Tier 3 detection or real customer data use in this implementation. The audit's zero raw identifiers transmitted refers only to the simulated action, where no external request is made; it is not evidence that a live provider flow has been verified, nor a legal compliance certification. Full story acceptance remains pending.
