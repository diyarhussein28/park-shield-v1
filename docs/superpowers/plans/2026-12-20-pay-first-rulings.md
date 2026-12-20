# Pay first — rulings, deferred minors and release checks of the build run

Collected on 2026-12-20 from the run ledger of `docs/superpowers/plans/2026-12-20-pay-first.md` (subagent-driven, 14 tasks,
commits `bc09527..666f3ef`). The ledger itself was scratch space and is deleted; this file is the record. Each ruling
says what was decided, why, and what it costs if wrong. The owner and the lawyer can overturn any of them.

**Fixed in the final fix wave (`7210e13`…`666f3ef`):** the Task 13 paywall items (switch-off behaviour, coupon text,
RevenueCat login check, silent tap), the Task 7 merged-accounts count, the Task 14 nits, and final-review minors 1–7, 9,
10 (handover §87 „After the final review“). Every other deferred minor below is still open and non-blocking.

## Rulings

- Ruling: handover §87 updated by the controller per phase (API, app, docs), not inside each implementer diff — keeps diffs focused — cost: handover lags.
- Ruling: implementers commit only; the controller pushes after a clean review — cost: none.
- Ruling: API test/migration commands run outside the sandbox (localhost blocked); implementers are told so — cost: permission prompts.
- Ruling: migrations are applied to the owner's local dev DB and test DB (dbmate up) — local only, reversible with db:rollback — cost: none.
- Task 1: ⚠️ outbox topic revenuecat.delete_customer has no handler until Task 8 (rows would wait) — none queued before provisional accounts exist; Ruling: Tasks 1–8 deploy together (production deploy after Task 8) — cost: none
- Task 4: Ruling: render outside the lock, lock only check→send→insert with a recipient re-check (plan said "render, send, insert all inside the transaction"; spec's binding goal is exactly-once, which holds) — cost: one extra re-read
- Task 5: Ruling: accept consent_records trigger change in new migration 20261220000100 (user_id may change only to the account P is merged into; every other column stays locked) — spec §8 E3 moves consents with the contract — cost: append-only rule narrowed (lawyer list)
- Task 5: Ruling: accept stricter E2 „empty“ (merged-into or store_held_by = history), complimentary pending when a merged provisional holds a paid contract, SecureAccountService in public providers — safer — cost: none
- Task 6: Ruling: accept the short gap (a stale queued store.sync for A landing seconds before P's first sync can expire A's row briefly: wipes active „Bin gleich zurück“ via trigger, sticker inactive for seconds; no mail) — record in handover §87 — cost: rare seconds-long gap
- Task 8: Ruling: RevenueCat v1 GET is get-or-create; a server-side read of a deleted provisional id is accepted under rule A1 (A1 guards device-level store transfers; id pseudonymous; DELETE removes it) — documented in code — cost: a transient customer in RevenueCat charts
- Task 10: Ruling: fix round 2 implements a deterministic in-memory sign-in intent honoured by gateTarget's signed-out branch (small gate change inside Task 10 rather than deferring to Task 11) — cost: Task 10 touches gateTarget
- Ruling: way out for a pending purchase (Ask to Buy / deferred): when the server says no contract (secure !== 'required') and the store keeps answering `pending`, /konto-sichern offers a neutral „Zurück zum Tarif“ that clears mustSecure (no contract → no confirmation duty, so no anti-goal breach) — Task 11 — cost: new key for owner OK
- Ruling: owned_elsewhere state must stay visible on /konto-sichern until the person taps „Anmelden“ — gate honours an in-memory marker like the sign-in intent — Task 11
- Task 11: Ruling: tarif public only when provisional or payFirstActive (spec "switch off = nothing changes" beats plan's PUBLIC += tarif) — cost: none
- Task 11: Ruling: required target via router.dismissTo + focus-guarded effects on /konto-sichern — cost: none
- Ruling: fix wave takes Important 1 + T13 final-wave minors + final Minors 1–7, 9, 10 + T14 nits — all small and contained; M5 (deletion leaves merged account) is a GDPR erasure gap, M7 prevents deleting an account mid-purchase — cost: a larger wave, one re-review
- Ruling: final Minor 8 (E3 without a contract; „Sie haben ParkShield gekauft“ wording usable for phishing) NOT fixed in code now — requiring a contract would block the Ask-to-Buy/pending path and a copy change needs owner + lawyer; recorded as open item in handover §87 + LEGAL §24 — cost: E3 code stays as strong as the sign-in code with misleading wording until decided
- Ruling: final Minor 11 accepted knowingly — email-code shows the right text on 429/code_wrong (a bug fix, not a pay-first behaviour), the Gate's signed-out signup-mode request is needed to know the switch, the welcome wait is bounded (4 s) with a busy state; listed for the owner in handover §87 — cost: tiny visible differences with the switch off
- Ruling: Recommendation 1 (held row moving to another verified account ends the customer's contract via the 2026-11-24 rule) and Recommendation 2 (with pay first on, /anmelden „Neues Konto“ starts e-mail first) are owner decisions — recorded as open items in handover §87, not built — cost: funnel comparison may undercount pay-first; rare contract end on cross-account restore
- Parked — F8 cascade releases a hold a merged P had on a verified customer V's store row when A is deleted (V's next sync without entitlement can end V's row until restore) — Ruling: accepted; narrow (same person controls V's store account and A's mailbox) and overshadowed by owner open item 2 — cost: rare contract end, fixable by restore
- Parked — tap re-read in the inconsistent "saved full, server provisional" sessionless form calls loginPurchases(P) before store/prepare — Ruling: accepted; it is a pay tap (rule A1 wording holds), state only reachable after a failed Keychain write — cost: RevenueCat sees P's id before consent in that edge

## Deferred minors

- Task 1: minor (deferred → Task 7): ops 409 no_email shown as generic error; ops hand-written types email: string
- Task 1: minor (deferred): Insertable<Users> makes email optional (CHECK guards at runtime)
- Task 2: minor (deferred): test name „verified session still reaches every route“ overclaims; resolveAny public (doc in AGENTS §7 via Task 14); harness JSDoc forward reference
- Task 3: minor (deferred): app.controller.ts:81 builds device label inline instead of appDevice
- Task 3: minor (deferred): ProvisionalService also instantiated by ops API/worker (domainProviders)
- Task 4: minor (deferred → Task 5/8): every sync of an unsecured provisional account re-runs the confirmation check and re-queues welcome_letter.check (idempotent noise)
- Task 4: minor (deferred): Stripe callers ignore a churn-twice 'deferred' (no retry; doc/log says "retried later") — practically unreachable; ConfirmationOutcome doc stale; one-connection test leaves SettingsService on shared pool
- Task 5: minor (deferred): spendPendingCode deletes the tries counter in a separate command (≤4 extra guesses once per success); verify_email counts right-code checks (DoS like magic_link.email); MULTI on two keys would CROSSSLOT under Valkey Cluster
- Task 6: minor (deferred): updateSame returns live for a skipped withdrawn row (old behaviour)
- Task 7: minor (deferred): count = accounts vs list = subscription rows (dupes, all statuses), no truncation hint; overview seq scan; purchasedAt type never null; a11y E2E for /kunden/ungesichert runs in CI only
- Task 8: minor (deferred): guard checks entitlement, not any purchase (future product not attached to parkshield_pro would be deletable); the 'kept' error log is the only signal for retention deleting an entitled account (whole-branch note)
- Task 11: minor (deferred): intro waits on two Keychain reads inside the 300 ms window (slow Keystore → intro skipped)
- Task 12: minor (deferred): no wait cover over /tarif → deep link cold start with server-only required shows paywall ≤5 s; notePayFirstOff can be overwritten by a late load
- Task 13: minor (deferred, FIX IN FINAL WAVE): paywall full-session form now logs RevenueCat in before reading packages and keeps the pay button enabled on a store error for EVERY full session on /tarif (tarif always passes the pay-first props) → changes behaviour with the switch OFF; Ruling: limit both to forms that started without a full session (pay-first path) — spec "switch off = nothing changes" — cost: none
- Task 13: minor (deferred, final wave): couponSessionChanged shown for a 'dropped' coupon (says re-checked, but removed) → show only for 'kept', neutral line for 'dropped'
- Task 13: minor (deferred, final wave): loginPurchases(me.id) on saved kind 'full' without checking me.provisional === false (rule A1 defence)
- Task 13: minor (deferred): tap with userId null (failed /v1/me) on the enabled button returns silently; only the storeUnavailable banner explains
- Task 14: minor (deferred): double blank line before "Phase B" in handover §87; LEGAL §24 could say Q4 is the spec's Q4 expanded
- Final review: minor (deferred): magic_link.ip (30/h per /24, shared with sign-in) on the no-way-out „Konto sichern“ — carrier-grade NAT could make a paid customer wait; watch during the 14-day comparison

## Release checks and open items noted during the run

- RELEASE (infra): test server Caddyfile puts basic auth on POST /v1/account/* (provisional, secure/*) — add to @scanner_api matcher before testing pay-first on test.park-shield.de; check Caddyfile.production too — **done** (`/v1/account/*` is in `@scanner_api`; the production Caddyfile has no basic auth)
- RELEASE/Task 14: App Review address shares one budget of 5 code requests/h between sign-in and „Konto sichern“ — mention in App Review notes — **done** (`docs/store-listing.md`)
- Task 6: open item (lawyer Q1): a hold is never released when the held contract ends for good → P kept forever (follows owner's "keep")
- Task 6: ⚠️ RELEASE: RevenueCat project transfer setting must be „Transfer to new App User ID“ (else P gets `pending`, not owned_elsewhere); verify no non-TRANSFER event names A after the move (sandbox test)
- RELEASE check: Android predictive back on /konto-sichern (device)
