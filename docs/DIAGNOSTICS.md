# US-5.3: Tracking QA, CAPI Deduplication & Funnel Leak Diagnostician

## Local workflow

1. Sign in, select a client workspace and choose **Funnel & Tracking QA**. Owner, admin, manager and editor may run it. Create a US-1.2 economics snapshot first: the server checks the scoped immutable values and independently recomputes the economics result in PostgreSQL.
2. Download the templates, then map authorized Meta or Google daily aggregate reports to the supported columns. Upload or paste at least one platform. Use INR net media spend, not gross billed cost. Use the same seven consecutive dates across platforms, exactly one daily row per ad, up to 80 ads total. Use local opaque ad aliases (A1 to A99999) and consistent cold/warm/unknown audience labels. Do not import person names, account IDs, campaign names, click IDs or raw event payloads.
3. Leave absent optional count metrics blank; use zero only for a measured zero. The required columns are date, ad_alias, audience, spend_inr, impressions. Optional columns are link_clicks, video_3s, video_15s, landing_page_views, leads, customers. Headers are case-insensitive; spaces, underscores and hyphens are normalized. Extra supported aliases: Day, Amount Spent (INR), Cost (INR), 3 Second Video Plays, 15 Second Video Plays; Google also accepts Clicks. Arbitrary native export layouts must be mapped manually. Use a Google cohort appropriate for the supplied conversion definitions; do not put all interactions in a link-click column.
4. Optional frequency CSV: platform,ad_alias,window_start,window_end,frequency. Enter only the actual platform-reported unique-reach frequency for the whole seven-day period, up to three decimal places. Frequency is not additive; missing frequency does not become zero.
5. Optional event sample CSV: event_name,event_alias,source. Map an actual shared test occurrence ID consistently to E1 through E99999 before upload; one row per event observation, source browser or server. Supported names: PageView, ViewContent, Lead, Purchase, CompleteRegistration, AddToCart, InitiateCheckout, Contact, Schedule, SubmitApplication. No raw event IDs, emails, phones or payloads. One browser and one server with matching alias and event name is sample matching only; missing, multiple or mismatched sample records require review.
6. If available, enter independently reconciled business-wide seven-day revenue and all paid net media spend for MER. Mark the eight manual tracking QA observations after actual inspection (unknown by default). Review results, source hash, unavailable metrics, fatigue flags and at most three suggested actions. Export JSON if required.

## Deterministic rules

| Metric | Calculation |
|---|---|
| CPM | 1000 × net spend / impressions |
| CTR | 100 × link clicks / impressions |
| Hook | 100 × 3-second video plays / impressions |
| Hold | 100 × 15-second video plays / 3-second video plays |
| Connect | 100 × landing page views / link clicks |
| LP CVR | 100 × leads / landing page views |
| CPL | net spend / leads; compare to saved net lead cost ceiling |
| CPA | 1.18 × net spend / acquired customers; compare to saved gross MAC |
| MER | independent business revenue / (1.18 × independent all-channel net media spend) |

All displayed ratios are weighted totals, not averages of daily percentages. Monetary values are integer paise; ratio calculations use exact rational arithmetic for comparisons. Any missing constituent, zero denominator or inconsistent daily rate is unavailable; an observed spend with zero outcomes is an explicit risk, not an infinite numeric cost. Attributed outcomes are not summed across platforms. Denominators and cohort compatibility must be verified externally. The 18% GST assumption follows the existing economics model and must be checked against actual billing/tax treatment.

The rank compares days 1–3 with days 5–7 (day 4 is included in full-window metrics only). Score is adverse relative change, or proportion above the economics ceiling if breached. Zero outcomes with positive spend and zero-ceiling breaches receive a fixed high-priority score; ties use stage order. This is a transparent ranking heuristic, not causal proof or external AI. Fatigue requires all three conditions: cold audience, true seven-day frequency greater than 3, declining weighted CTR and rising weighted CPM. Unknowns are identified. Recommendations prioritize the worst observed stage, tracking failures and fatigue, with a maximum of three. No automatic budget changes.

## QA reference and release gate

Inspect the live test views only in an authorized sandbox. Reference: [Meta Conversions API](https://www.facebook.com/business/tools/conversions-api), [Google Tag Manager preview](https://support.google.com/tagmanager/answer/6107056), [Google Ads CTR definition](https://support.google.com/google-ads/answer/2615875).

The report is request-local and browser memory only, with a deterministic SHA-256 identifier binding the normalized inputs, economics source and results. The app does not persist imported rows, event evidence or reports. No external inference, platform API/MCP connection, tagging changes, publishing or spend. Role, resource and tenant access are enforced server-side with denial audit events. Report output is informational and is not a signed approval or proof that any platform deduplicated an event.

Pending: hosted Auth/PostgREST migration and multi-account checks; interactive browser acceptance; actual native export mapping/attribution and official account test-event verification; authorized read-only platform MCP/API integration; stronger longitudinal and causal diagnosis; independent actual business revenue/cost reconciliation. No production acceptance or real ad account data has been established.
