# US-7.1 normalized webhook and lead CRM

Local implementation, not a connected or production-ready CRM. Open Client workspaces → Lead CRM & Pipeline.

## Sandbox configuration
1. Apply migrations to an authorized fictional-data sandbox only. Existing duplicate tenant phone/email records will block the uniqueness migration; review manually before applying.
2. In the application, a workspace owner selects permitted sources and generates a 256-bit secret. Copy it once into an authorized server-side integration secret store. Only SHA-256 is stored in the private config table. Rotation or disable revokes the previous secret.
3. The Next.js webhook route is disabled unless the server environment sets CRM_WEBHOOK_ENABLED=true. No service-role key is used. The database RPC is independently protected by the per-workspace secret and source allowlist; an owner-configured RPC can be invoked directly with that secret (the HTTP flag is not a database kill switch). Disable the workspace configuration to revoke access.
4. Send normalized JSON (not the raw third-party webhook) to POST /api/webhooks/{workspace_uuid}, with Content-Type: application/json and X-Webhook-Secret. Never put secrets in URLs or client JavaScript.

Example fictional payload:
```json
{
  "source": "website",
  "eventId": "demo-event-001",
  "phone": "98765 43210",
  "email": "fictional@example.test",
  "intent": "quote",
  "escalation": "none",
  "utm_source": "demo",
  "utm_medium": "form",
  "utm_campaign": "demo-launch",
  "utm_content": "variant-a",
  "utm_term": "demo",
  "gclid": "fictional-gclid"
}
```
Accepted sources: website, meta, whatsapp, razorpay. Each requires an upstream trusted adapter to verify platform origin/proof and map into this contract. Source labels do not prove a real Meta, WhatsApp or Razorpay event. In particular, the Razorpay source is only lead capture, never payment confirmation. Required fields: source, eventId, intent, escalation, and at least one valid Indian mobile or email. Optional attribution fields are bounded strings. Use opaque event IDs, no sensitive data in attribution fields, and no raw message bodies. Payload size is bounded to 16 KB on HTTP and database. No opt-in flag is inferred or overwritten.

## Behavior
- India mobile normalized to +91; email normalized trim/lowercase. Deduplicate by either identifier within each workspace. Avoid automatic merges where identifiers disagree, persist a conflict event and manual alert, return 409 (also on exact conflict retries). The operator can locate original data via source and opaque event reference.
- Same source/event ID and normalized request hash retry is idempotent. Changed payload with same event ID returns 409. No new alert for exact retries. Lead retains existing stage, consent, first-known attribution per field and active assignee; event history preserves per-event attribution.
- Deterministic scoring (not predictive AI): quote 70, consultation 50, information 25, unknown 0, plus 10 when both contact fields are present. HOT ≥70, WARM ≥40, otherwise COLD. Anger/refund classification is supplied upstream, not inferred from free text. Escalation is sticky on the lead, never auto-cleared.
- Round-robin by stable member UUID across eligible owner/admin/manager/editor roles; assign on ingest if unassigned or prior assignee is no longer eligible. Membership provisioning is separate. Visual six-stage pipeline, optimistic stage mutation and internal alert acknowledgement, all tenant scoped.
- Alert stored in same database transaction as accepted event or identity conflict; CRM polls every 15 seconds while open. No external message/push, no delivery SLA guarantee. The board shows latest 200 leads, 100 alerts and 100 events; aggregate counts are untruncated.
- No outbound messages, spending, payment action or live provider connection.

## Outstanding acceptance
Real source signature validation/adapters, n8n configuration, hosted migrations/auth/PostgREST, distributed abuse/rate limits, secure secret storage and log redaction verification, real data privacy/consent/retention/deletion process, production concurrency and delivery timing, sales-team-specific roster and notification worker, Tier 3 inference/free-text human escalation, manual identity resolution, authenticated browser acceptance and external alert within 60 seconds remain pending. Do not expose the endpoint to live leads until these are tested.
