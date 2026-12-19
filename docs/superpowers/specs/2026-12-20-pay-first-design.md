# Pay first, e-mail right after — design

Date: 2026-12-20. Status: design approved by the owner (§12), nothing built. Owner approved option A of
`docs/superpowers/specs/2026-12-19-app-redesign-2027-design.md` §9.1 (provisional account, e-mail after payment).
Binding rule (owner relaying the lawyer, 2026-12-19): **the e-mail is mandatory right after the payment**, so the
contract confirmation can be sent; no skip, the app stays on „Konto sichern“ until the e-mail is verified with the
code, also after a restart or a reinstall. Paywall texts („Zahlungspflichtig bestellen – 19,99 € / Jahr“, the
Lifetime button, the immediate-start consent, the renewal sentence) keep their approved wording.

Code references are `path:line` at commit `3ccc4c1`.

---

## 1. Intent

About 117 installs led to 14 sign-up starts and 0 payments. Today the first thing after the welcome slides is an
e-mail wall (`/registrieren`), before the person has seen the price or the product. Pay-first moves the paywall
directly behind the welcome slides and asks for the e-mail in the moment of highest commitment: right after the
store sheet said „Gekauft“.

**Goals**
- A person without an account can buy the yearly plan or Lifetime from the store sheet (App Store / Google Play
  through RevenueCat) straight after the welcome slides.
- Right after the purchase the app shows one mandatory step „Konto sichern“ (e-mail → 6-digit code). The state
  lives on the server, so no restart, reinstall or device switch escapes it.
- The contract confirmation (mail + PDF, § 312f BGB) goes out exactly once, as soon as the e-mail is verified.
- An existing customer who reinstalls never loses protection because the store moved their purchase.

**Non-goals**
- Pay-first for the Stripe checkout in the app (test-only fallback, §7.2) or on the website (no checkout there).
- Sign in with Apple / Google (option B of §9.1).
- Device attestation (App Attest / Play Integrity) for provisional accounts — only if abuse shows up (§5.4).
- Changes to the welcome letter, sticker order, alerts or the redesign screens beyond the new step.

**Anti-goals** (a build that does these has failed)
- Any skip, ✕, „Später“, back gesture, demo or deep link that leaves „Konto sichern“ once a contract exists.
- Telling the person whether an address already has an account before the code proved the mailbox (enumeration).
- Sending a contract confirmation twice, or never, for a paid contract whose owner verified an e-mail.
- A provisional account ever ending, moving or hiding the contract of a verified account.
- RevenueCat seeing an id before the person tapped a pay button (the store would transfer purchases, §7.1).
- New personal data: the provisional account holds no name, no e-mail, no device id; nothing in logs.
- Changing a legal text without the lawyer, a free trial, fake urgency or a pre-ticked consent.

## 2. Today's flow, in code

1. `/willkommen`: the last slide leads to `/registrieren` or `/anmelden` (`apps/mobile/src/app/willkommen.tsx:57-59,161,178`).
2. `/registrieren` = e-mail + code (`apps/mobile/src/app/registrieren.tsx:22-70`, component `components/email-code.tsx`).
   `POST /v1/auth/email/request` **creates the `users` row already on the request**, unverified
   (`apps/api/src/auth/auth.service.ts:93-112`); `verify-code` signs in and sets `email_verified_at`
   (`auth.service.ts:156-203, 231-241`) and claims complimentary access (`auth.service.ts:242-246`).
3. Gate (pure, unit-tested) `gateTarget()` (`apps/mobile/src/app/_layout.tsx:75-101`): signed in on a public
   screen and `newAccount` → `/app-sperre?next=tarif` → `/tarif?flow=signup` (`_layout.tsx:94-99`). Public screens:
   `_layout.tsx:56-64`. `newAccount` = no non-complimentary subscription row (`apps/api/src/profile/profile.controller.ts:50-63`).
4. `/tarif` (`apps/mobile/src/app/tarif.tsx`), `CheckoutForm` (`apps/mobile/src/components/subscription.tsx:247`):
   loads `/v1/billing/subscription` and `/v1/me` (session) (`subscription.tsx:332-355`), then
   `POST /v1/billing/store/prepare` records the immediate-start, AGB and privacy consents and returns our UUID
   (`subscription.tsx:436-442`; `apps/api/src/billing/store-sync.service.ts:290-322`; route needs a session,
   `apps/api/src/billing/store.controller.ts:19-36`). „Später“ exists (`tarif.tsx:62-84`).
5. RevenueCat `app_user_id` = our user UUID, never anonymous (`apps/mobile/src/lib/purchases.ts:9-10, 33-47`); the
   app logs RevenueCat in on every signed-in start (`apps/mobile/src/lib/auth.tsx:70-75`).
6. After the purchase: webhook / `store/sync` → `syncMain` inserts the contract with `contract_no` and the linked
   immediate-start consent of the last 48 h (`store-sync.service.ts:325-345, 486-518`); `afterSync` queues the
   welcome-letter check and payment@ and calls `sendContractConfirmation` (`store-sync.service.ts:660-689`), which
   mails **`u.email`** (`apps/api/src/billing/billing.service.ts:802-843, 910-941`) and records
   `contract_confirmations` (no unique key, `db/migrations/20261207000000_contract_confirmations.sql:5-16`).
7. Then `/benachrichtigung-einrichten` → `/erfolg` → add the car (`tarif.tsx:144`).

Facts that shape the design:
- `users.email` is `citext NOT NULL UNIQUE`, plaintext (`db/migrations/20261109000000_schema_v3.sql:61`).
- **`run_retention()` deletes every customer with `email_verified_at IS NULL` after 24 h**
  (`db/migrations/20261218000200_promo_reservations_retention.sql:67-68`) — with cascades, that would delete a
  paid provisional account and its contract. Must change (§4).
- A 401 with a token makes the app delete its session (`apps/mobile/src/lib/api.ts:42`, `lib/auth.tsx:61-65`):
  a provisional session must never get a 401 from a route it may not use.
- The session token is in the Keychain/Keystore with `THIS_DEVICE_ONLY` (`apps/mobile/src/lib/session.ts:10-12`):
  lost on Android uninstall and on a new phone; on iOS a reinstall usually keeps it (not guaranteed).
- RevenueCat transfers a store account's purchases to the newly logged-in app user (default „Transfer“ behaviour),
  even on a repeat purchase of an owned non-consumable and at the first SDK login (`docs/handover.md` §42, §75c
  item 4). Our `takeOver` then ends the other account's contract (`store-sync.service.ts:540-576`), and a sync of
  the account that lost it expires its store rows (`store-sync.service.ts:386-395`).
- In-app Stripe is only used when the store SDK is unavailable (Expo Go, no key) (`apps/mobile/src/lib/billing.ts:54-64`);
  Stripe checkout needs `user.email` for the customer (`billing.service.ts:385-402`).
- Vehicles need an entitlement (`apps/api/src/vehicles/vehicles.service.ts:165-166`): an account without any
  subscription row holds no vehicles or codes.
- Every customer row gets a customer number by trigger (`db/migrations/20261130000000_welcome_letters.sql:18-27`).

## 3. Approaches for the provisional account

| | (1) Nullable e-mail + provisional state on `users` | (2) Separate `provisional_accounts`, merged later | (3) Device-bound only (RevenueCat anonymous id, no server account) |
|---|---|---|---|
| Consents before the purchase | normal `consent_records` | needs parallel tables (FKs point to `users`) | impossible server-side (prepare needs a user) |
| Server knows a paid but unverified customer | yes, normal `subscriptions` row | no row possible until merge (`subscriptions.user_id` FK) | no: webhook ids that are not our UUIDs are dropped (`store-sync.service.ts:256-275`) |
| Gate „Konto sichern“ survives reinstall | yes (server state + restore) | partly | no (device only) |
| RevenueCat | our UUID from the first purchase, never anonymous (rule kept) | same UUID must become `users.id` later | breaks the „never anonymous“ rule; logIn later aliases |
| Cost | `email` nullable: typecheck shows every reader (~58 files mention an `email` field), mail guard, retention change | duplicate session/consent/billing paths | small code, but fails the lawyer's rule |
| Risk | null e-mail reaching a mail or Stripe call (caught by types + allowlist) | two half-identities, merge bugs | lost payments with no contract record |

Variant (1b): keep `NOT NULL` and store a placeholder `p-<uuid>@provisional.invalid`. Cheaper (no type churn) but
a magic value that can silently flow into mails, Stripe, exports and ops search; nothing forces each path to think.

**Recommendation: (1).** Only (1) keeps the purchase, the consents and the „must verify“ state on the server under
the same UUID RevenueCat already uses, with today's billing code. Use (1b) only if the typecheck fallout turns out
much larger than expected; then the same allowlist and mail guard still apply.

## 4. Data model and migration

Migration `db/migrations/2026122xxxxxxx_provisional_accounts.sql` (dbmate):

```sql
-- migrate:up
-- Pay first (design 2026-12-20): a provisional customer has no e-mail until „Konto sichern“ after the payment.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;            -- UNIQUE stays; NULLs never collide
ALTER TABLE users ADD COLUMN provisional_at timestamptz;      -- set at creation, kept as history
ALTER TABLE users ADD COLUMN merged_into uuid REFERENCES users(id) ON DELETE SET NULL;  -- §8 rule E3
ALTER TABLE users ADD CONSTRAINT users_email_or_provisional
  CHECK (email IS NOT NULL OR (kind = 'customer' AND provisional_at IS NOT NULL));
CREATE INDEX users_provisional_idx ON users(created_at) WHERE email IS NULL;
-- §7.1 guard: the RevenueCat app user id that currently holds this store contract when it is not the row's user.
ALTER TABLE subscriptions ADD COLUMN store_held_by uuid REFERENCES users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION run_retention() ...   -- full copy of 20261218000200, only the users rule changes:
  -- unverified sign-up requests (e-mail given, never confirmed): 24 h, as before
  DELETE FROM users WHERE kind = 'customer' AND email IS NOT NULL AND email_verified_at IS NULL
     AND created_at < now() - interval '24 hours';
  -- provisional accounts that never reached the store sheet: 24 h; that consented to a purchase: 7 days;
  -- never while any contract row exists (a paid account is never deleted by retention)
  DELETE FROM users u WHERE u.email IS NULL
     AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id)
     AND u.created_at < now() - CASE WHEN EXISTS (SELECT 1 FROM consent_records c WHERE c.user_id = u.id)
                                     THEN interval '7 days' ELSE interval '24 hours' END;

-- migrate:down
-- Only possible while no paid provisional account exists (the SET NOT NULL fails otherwise, on purpose).
DELETE FROM users u WHERE u.email IS NULL AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id);
CREATE OR REPLACE FUNCTION run_retention() ...   -- previous body of 20261218000200 unchanged
ALTER TABLE subscriptions DROP COLUMN store_held_by;
DROP INDEX users_provisional_idx;
ALTER TABLE users DROP CONSTRAINT users_email_or_provisional;
ALTER TABLE users DROP COLUMN merged_into;
ALTER TABLE users DROP COLUMN provisional_at;
ALTER TABLE users ALTER COLUMN email SET NOT NULL;
```

The 7-day window covers store payments that complete late (Google „pending“, Ask to Buy). Retention days as
settings (`provisional.retention_hours`, `provisional.consented_retention_days`) if the SQL function can read them;
otherwise constants with a comment (they are retention, not limits).

Then `npm run db:types` (`users.email: string | null`, the new columns) and `npm run db:check`.

**Encryption / blind index:** none new. `users.email` stays plaintext citext as today; the pending address during
„Konto sichern“ lives 15 min in Valkey with an HMAC of the code, exactly like `EmailChangeService`
(`apps/api/src/profile/email-change.service.ts:55-93`). A provisional account stores: `preferred_lang`,
`customer_no` (trigger), its session (token hash, device label), consents (IP hash, as today) and store contract
data. Number gaps from deleted provisional accounts are like today's deleted sign-up requests.

**Type boundary:** `AuthContext.email` (`apps/api/src/auth/session.service.ts:8-16`) stays `string` for full
sessions; provisional sessions get `ProvisionalAuthContext { provisional: true; email: null }` and reach only the
allowlisted handlers (§5.2), so the ~all other handlers keep compiling. Code that selects `users.email` directly
(mails, complimentary, privacy export, payment-failed, ops) handles `null`; `MailService.send` refuses an empty
`to` with a typed error instead of calling the provider.

## 5. API

### 5.1 New endpoints

| Route | Auth | Does |
|---|---|---|
| `GET /v1/app/signup-mode` | public, static | `{ payFirst: boolean }` from setting `signup.pay_first` (kill switch, default **off**). The app needs it before any session (`GET /v1/app/config` is signed-in only, `profile.controller.ts:119-128`). |
| `POST /v1/account/provisional` | public | Body `{ platform, locale }`. 404 `pay_first_off` when the switch is off. Creates `users(email NULL, provisional_at now(), preferred_lang)` + a session (`SessionService.create`, device label as today) and returns `{ token, expiresAt, userId }`. |
| `POST /v1/account/secure/request` | provisional session | Body `{ email }`. Always `202 { ok: true }` whatever the address (no enumeration). Stores the pending address + code HMAC in Valkey (15 min, 5 tries), mails template `secure_account_code` (code only, no link). App Review address: fixed code, no mail (`auth.service.ts:116-135`). |
| `POST /v1/account/secure/verify` | provisional session | Body `{ code }`. Applies rule E1/E2/E3 (§8) in one transaction, audit `user.account_secured` (ids only), outbox `account.secured`. Returns `{ outcome: 'attached' \| 'replaced_empty' \| 'joined_existing', token? }` (`token` only for E3: the session of the existing account; the provisional session is revoked). Errors as `email_change`: `code_wrong` + `attemptsLeft`, `code_expired`, `email_unavailable` (staff, suspended, pending deletion — said only after the code). |

### 5.2 Provisional sessions: fail closed

- `SessionService.resolve` (`session.service.ts:46-74`) returns provisional sessions only when asked
  (`resolve(token, { allowProvisional: true })`). `SessionGuard` (`apps/api/src/auth/guards.ts:33-48`) asks only on
  handlers marked `@AllowProvisional()`; elsewhere a provisional token gets **403 `account_not_secured`, never 401**
  (a 401 makes the app delete the session, `api.ts:42`). The chat gateway (`chat.gateway.ts:123`) and the support
  controller (`support.controller.ts:54`) keep the default (no provisional).
- Allowlist (and nothing else): `GET /v1/me` (id for RevenueCat), `GET /v1/me/profile`, `GET /v1/billing/subscription`,
  `POST /v1/billing/store/prepare`, `POST /v1/billing/store/sync`, `POST /v1/billing/promo/check`,
  `POST /v1/billing/promo/release`, `GET /v1/legal/checkout-texts` (public anyway), `GET /v1/app/config`,
  `POST /v1/account/secure/request|verify`, `POST /v1/auth/logout`.
- Stripe `POST /v1/billing/checkout` stays off the list (needs an e-mail, §7.2).

### 5.3 What `/v1/me/profile` and the gate get

`GET /v1/me/profile` (`profile.controller.ts:41-77`) adds:
- `provisional: boolean` and `email: null` for a provisional account;
- `secure: 'none' | 'required' | 'move_purchase'` — `required` when the provisional account has **any**
  subscription row (live, past due, paused, incomplete, ended: a payment happened, so the confirmation duty exists);
  `move_purchase` for a verified account that just joined a provisional purchase whose store transfer is not
  done yet (E3, non-blocking banner); otherwise `none`.
- `newAccount` unchanged.

### 5.4 Abuse controls

| Limit (`apps/api/src/core/rate-limit.service.ts`, overridable `ratelimit.*`) | Default |
|---|---|
| `account_provisional.ip` (truncated IP) | 10 / h |
| `account_provisional.global` (key `all`) | 300 / h — sudden waves stop at the cap; ops can raise it |
| `account_secure.user` (per provisional account) | 5 / h (code mails) |
| `account_secure.email` (sha256 of the address) | 5 / h (no mail bombing of a third party) |
| `account_secure.verify` (per provisional account) | 15 / h, plus 5 tries per code |
| `promo.public_ip` also enforced on `promo/check` for provisional sessions | so new provisional accounts cannot multiply the per-user coupon limit |

- A provisional account is created lazily by the **first pay tap or coupon check**, never by opening the paywall.
- `apps/api/src/security/routes.test.ts`: `'POST /v1/account/provisional': { kind: 'rate', limits: ['account_provisional.ip', 'account_provisional.global'] }`
  and `'GET /v1/app/signup-mode': { kind: 'static' }` in `PUBLIC` (`routes.test.ts:16`). New registry `PROVISIONAL`
  in the same file: the exact set of `@AllowProvisional()` routes; a new one fails the test until listed.
- Kill switch `signup.pay_first` in `apps/api/src/ops/settings-registry.ts` (like `promo.store_enabled`, line 194):
  off = no new provisional accounts; existing ones keep working and can still secure.
- No personal data in logs: log user ids only, never addresses (as `email-change.service.ts:158-168`).

## 6. App flow

### 6.1 Screen order (store build, `payFirst` on, no session)

1. `/willkommen` — last slide: primary → `/tarif` (was `/registrieren`); „Ich habe schon ein Konto“ → `/anmelden`
   unchanged. iOS `/messung` detour unchanged (`_layout.tsx:89`).
2. `/tarif` (now public; add `tarif` and `konto-sichern` to `PUBLIC`, `_layout.tsx:56-64`): plan card and both
   § 312j buttons unchanged, coupon field, „Demo ansehen“, „Käufe wiederherstellen“, a visible
   **„Schon Kunde oder Gratiszugang? Anmelden“** (→ `/anmelden`), „Später“ (§12 Q1).
3. Pay tap: no session → `POST /v1/account/provisional` → `setSession` → `store/prepare` → `loginPurchases(P)` →
   store sheet. Purchase cancelled: stay on `/tarif`, keep the provisional session for a retry.
4. Paid → **`/konto-sichern`** (new screen, redesign frame style): „Fast geschafft – Konto sichern“, one line „Ihr
   Kauf ist erfolgt. Die Vertragsbestätigung senden wir an diese E-Mail-Adresse.“, the `EmailCode` component with a
   new mode that calls `/v1/account/secure/*`. No back arrow, no ✕, no demo, Android back button blocked
   (`BackHandler`), header `headerBackVisible: false`, `gestureEnabled: false`.
5. Verified (E1/E2) → `/app-sperre?next=alerts` (Face ID offer; add `alerts` to its `next` values) →
   `/benachrichtigung-einrichten` (push, optional SMS) → `/erfolg` → add the car. E3 → the same, after the app
   switched to the existing account's session (§8).

Step bar: „Schritt 1 von 2“ on `/tarif`, „Schritt 2 von 2“ on `/konto-sichern` (`SIGNUP_STEPS`,
`registrieren.tsx:15`). Copy: new keys in `apps/mobile/src/lib/i18n.ts` (de first, then en).

### 6.2 Gate

`gateTarget()` gets `secure?: 'none' | 'required' | 'move_purchase'` and `provisional?: boolean`, and its first rule
becomes (before the demo rule at `_layout.tsx:87`):

```
if (s.signedIn && s.secure === 'required') return s.first === 'konto-sichern' ? null : '/konto-sichern';
if (s.demo) return null;
if (!s.signedIn || (s.provisional && s.secure !== 'required')) { …today's session-less rules, PUBLIC incl. tarif… }
```

- Server-persisted: `secure` comes from `/v1/me/profile` (ProfileProvider), so it survives restarts and new devices.
- Mirrored on the device: right after a successful store purchase the app sets a SecureStore flag `ps.mustSecure`
  and routes to `/konto-sichern` even if the server has not synced yet; on start, a provisional session with the
  flag calls `store/sync` before the gate decides. The flag clears after `verify`.
- Deep links, notification taps and `/app/*` landings all hit the gate first; while `required` they end on
  `/konto-sichern`.
- `api.ts`: 403 `account_not_secured` → `router.replace('/konto-sichern')`, session kept.
- RevenueCat: `auth.tsx:70-75` must **not** log a provisional session into RevenueCat at start; only the purchase,
  coupon and restore calls do (`purchases.ts:84-105`), after `prepare`.

### 6.3 Restart, reinstall, restore

| Case | What happens |
|---|---|
| App killed after paying | session in Keychain → `secure: required` → `/konto-sichern` |
| iOS reinstall | Keychain usually kept → same as above; if not → next row |
| Android reinstall, new phone, restore from backup (session `THIS_DEVICE_ONLY` gone) | welcome → `/tarif`. „Käufe wiederherstellen“ without session creates provisional P′, `logIn(P′)`, `restorePurchases()` → RevenueCat TRANSFER P→P′ → `takeOver` moves the contract to P′ (allowed: both provisional) → `secure: required` on P′. A second tap on „Kaufen“ ends the same way (store says „already owned“ and transfers). P is deleted by retention once empty. |
| Purchase belongs to a verified account (existing customer reinstalls) | §7.1 guard: nothing moves; the app shows the existing text `storeErrOtherAccount` (`apps/mobile/src/lib/i18n.ts:709`) with „Anmelden“ |

### 6.4 Funnel steps

Add to `packages/shared/src/funnel.ts` (no migration; `step varchar(40)`): `paywall_signin_tap`,
`secure_view`, `secure_code_sent`, `secure_done`, `secure_existing` (E2/E3), `restore_tap`. `register_*` keep
counting the e-mail-first path. `purchase_done` already exists (`subscription.tsx:270-273`).

## 7. Payments

### 7.1 App Store / Google Play (RevenueCat)

- The provisional UUID is the RevenueCat `app_user_id` from the first purchase on; the „never anonymous“ rule
  (`purchases.ts:9-10`) holds. `prepare` works unchanged for a provisional session (consents under P).
- `sendContractConfirmation` (`billing.service.ts:802`): recipient = the contract user's verified e-mail, or for a
  provisional user with `merged_into`, that account's verified e-mail; none → return `'deferred'` (no throw, no
  `contract_confirmations` row). `afterSync` (`store-sync.service.ts:669-689`) already retries a live contract
  without confirmation on every sync; payment@ is keyed by `rc:new:<id>` and the welcome-letter check is
  idempotent, so repeats are harmless.
- **Guard for existing customers (the riskiest case, §12).** An existing customer reinstalls, sees the paywall and
  taps „Kaufen“ or „Wiederherstellen“; the store hands back their purchase and RevenueCat files it under the new
  provisional id. Rules:
  1. `takeOver` (`store-sync.service.ts:540-576`) never moves or ends a row of a **verified** account to a
     provisional one; instead it sets that row's `store_held_by = P`, `syncMain(P)` creates nothing and
     `store/sync` answers `{ status: 'owned_elsewhere' }` → app shows `storeErrOtherAccount` + „Anmelden“.
  2. `syncMain` of the verified account with no subscriber (`store-sync.service.ts:386-395`) does not expire rows
     whose `store_held_by` is a provisional account; renewals arriving under P update that row (period, status,
     price) through the held link.
  3. `receive()` for a `TRANSFER` from a verified to a provisional account queues only P's sync (rule 1 handles it).
  4. When the customer signs in and the app runs `logIn(A)` + restore, RevenueCat transfers back; `syncMain(A)`
     clears `store_held_by`. Nothing was ever ended, so the sticker kept working.
- Lifetime: same path (non-consumable through RevenueCat); a repeat purchase of an owned Lifetime returns at once
  (handover §42), which is exactly case 1.

### 7.2 Stripe fallback

Stripe in the app is only used without store billing (`billing.ts:54-64`). Stripe Checkout with a customer
without an e-mail would ask for an (unverified) e-mail itself, and `checkout()` needs `user.email`
(`billing.service.ts:391-396`). Decision: **pay-first only when `isStoreBillingAvailable()`**; a Stripe-only build
keeps today's e-mail-first order (`/willkommen` → `/registrieren`). `POST /v1/billing/checkout` answers 403
`account_not_secured` to provisional sessions. Website: unchanged (no checkout there since 2026-11-24).

### 7.3 Store coupons

`promo/check` and `promo/release` are allowlisted; the reservation is under P; the match uses the subscription id
(`store-sync.service.ts:711-734`), so E1/E2 need nothing. E3 moves P's `promo_reservations` to A in the merge
transaction. Extra per-network limit for provisional sessions (§5.4). iOS offer-code sheet: unchanged.

### 7.4 Complimentary access

Grants are claimed only by verified sign-up/sign-in (`docs/complimentary-access.md:18-19`,
`complimentary.service.ts:342-353`). The paywall's „Schon Kunde oder Gratiszugang? Anmelden“ is the way in for
invitees. A provisional account that paid and then secures an invited address: `claim` runs after `verify` and keeps
the grant pending because a paid contract exists (existing rule, `complimentary.service.ts:367-372`).

## 8. The e-mail after the payment

After the code proved the mailbox (never before):

| Rule | Address | What happens |
|---|---|---|
| **E1** | no account | P gets `email`, `email_verified_at`, `last_login_at`; same UUID, so RevenueCat, contract and consents stay. |
| **E2** | account A that is **empty**: customer, active, no subscription row of any provider, no vehicle, no open data request (e.g. an old sign-up that never paid, or a sign-in request < 24 h, `auth.service.ts:102-106`) | A is deleted in the same transaction (its sessions with it), P takes the address. Audit `account.replaced_empty` (both ids). |
| **E3** | account A with history (any contract, incl. ended or complimentary) | The person continues **as A**: `P.merged_into = A`, P's `consent_records` and `promo_reservations` move to A, P's sessions are revoked, a session for A is returned. P's missing contract confirmation is sent at once to A's address (recipient through `merged_into`). The app then runs `loginPurchases(A)` + `restoreStorePurchases(A)` + `store/sync`; in `syncMain(A)` a row of an account merged into A whose purchase A's subscriber now holds is **re-owned** (`UPDATE subscriptions SET user_id = A`), keeping its contract number and its confirmation (no second mail). Until then `/v1/me/profile` says `move_purchase` (banner + automatic retry on each start, not blocking: the legal duty is already met). If A already has another live contract, the re-owned row becomes `incomplete` (existing double-contract rule, `store-sync.service.ts:486-524`) and the app shows the store's refund route. |
| — | staff, suspended, pending deletion | `email_unavailable` after the code; the person enters another address. |

**Exactly once.** Outbox topic `account.secured` → handler calls `sendContractConfirmation` for every contract of
the account without a `contract_confirmations` row. `sendContractConfirmation` runs check → send → insert inside a
transaction that holds `SELECT … FROM subscriptions WHERE id = $1 FOR UPDATE`, so a webhook sync and the outbox
handler cannot both send. At-least-once remains only for a crash between the provider call and the commit (as
today). Same handler: complimentary `claim`, welcome-letter check.

**Contract date and withdrawal period.** The contract is concluded at the store purchase; the PDF keeps
`startedAt = original_purchase_at` (`billing.service.ts:865`) and the immediate-start consent time
(`billing.service.ts:929`). The confirmation's own date is `contract_confirmations.sent_at`. The withdrawal period
runs from the purchase as today (the withdrawal information is shown in the app before the purchase); the lawyer
confirms (§10).

## 9. Clean-up

- **Never paid:** provisional accounts without any contract row are deleted after 24 h (no consent) or 7 days
  (consented to a purchase) by `run_retention()` (§4). Cascades take sessions and devices; consents are kept with
  `user_id = NULL` as today (`ON DELETE SET NULL`).
- **Paid, never verified:** never deleted while a contract row exists. The app is unusable (gate), nothing is
  performed (no vehicle, no code, no sticker). No push or e-mail reminder is possible (no address, no device
  registration before the step). Ops dashboard: a count „bezahlt, Konto nicht gesichert“ and a list by contract
  number, store and purchase date (no personal data). When the store ends the contract (not renewed, refunded,
  revoked) and the account is still unverified: delete it `provisional.paid_unverified_days` (proposed 90) after the
  end. A Lifetime purchase never ends: the account stays until verified or refunded (§10 Q1).
- **Merged (E3):** P is deleted by the „never paid“ rule as soon as its rows were re-owned.
- **RevenueCat:** a provisional id only reaches RevenueCat after a pay or restore tap. Our account deletion never
  deletes RevenueCat customers today (no call in `apps/api/src/privacy`); add one worker job
  `revenuecat.delete_customer` for deleted accounts that never bought (REST v1 delete subscriber), shared with the
  normal account deletion. Customers with purchases stay at RevenueCat as the store record.
- **Privacy notice:** a new paragraph (provisional account, what it stores, deletion times) — lawyer (§10).

## 10. Questions for the lawyer

1. § 312f Abs. 2 BGB: the confirmation goes out when the e-mail is verified (seconds to days after the purchase);
   until then the app cannot be used. Is that „within a reasonable time, before performance begins“? What must we
   do for a customer who pays and never gives an e-mail (above all Lifetime)?
2. Is the immediate-start declaration (§ 356 Abs. 4, § 357a Abs. 2 BGB) still effective when its confirmation
   reaches the customer only after the e-mail step?
3. Does the withdrawal period start at the purchase (pre-contract information in the app), unchanged by the later
   confirmation?
4. E3: sending the confirmation of a purchase made without an account to the address of an existing account whose
   mailbox the person just proved, and joining the purchase to that account — anything to add to the texts?
5. Privacy policy: the provisional account (data, 24 h / 7 days / after contract end) — wording.
6. A real double purchase kept as `incomplete` (refund through the store): does it need its own confirmation?

## 11. Test plan

**API integration** (`apps/api/src/test/harness.ts`: `createHarness`, `resetState`, `mailbox`, `setSetting`):
- `account/provisional`: switch off → 404; limits per IP and global; returns a working session.
- Provisional session: allowlisted routes work; every other route → 403 `account_not_secured` (never 401); chat
  socket refuses; `routes.test.ts` `PUBLIC` and `PROVISIONAL` registries pass.
- `store/prepare` as P records consents; fake store purchase → contract row for P, **no** mail in `mailbox`, no
  `contract_confirmations` row, payment@ queued once.
- E1: request (same answer for new/existing address) → code from `mailbox` → verify → address set, confirmation
  mail with PDF exactly once (run the `account.secured` handler and a sync concurrently), audit without address.
- E2: empty account A (request only / verified but never paid) → A gone, P keeps its UUID and contract.
- E3: A with an ended contract → session for A, P merged, confirmation to A's address once; fake TRANSFER P→A →
  row re-owned, same `contract_no`, no second mail. A with a live contract → `incomplete` row, error log.
- Guard: A with a live store contract, fake TRANSFER A→P → A's row stays `active`, `store_held_by = P`, P gets
  `owned_elsewhere`; a RENEWAL under P updates A's row; TRANSFER back clears the hold.
- `run_retention()`: P without consent deleted after 24 h, with consent kept to 7 days, paid P never deleted,
  merged P deleted once empty; unverified e-mail sign-ups still 24 h. `npm run db:check`.
- App Review address on the secure step: fixed code, no mail.
- Complimentary grant + paid P → claim waits. Coupon check as P: per-user and per-network limits.

**App Jest** (`npm --prefix apps/mobile test`):
- `gateTarget`: `required` wins over demo, link landings and every screen; provisional unpaid behaves like no
  session; verified `newAccount` unchanged; `/tarif` public.
- `api.ts`: 403 `account_not_secured` keeps the session and routes to `/konto-sichern`.
- `CheckoutForm`: no session → creates P only on pay tap or coupon check; Stripe-only build → e-mail first; restore
  without session creates P′; `owned_elsewhere` → `storeErrOtherAccount` + „Anmelden“.
- `auth.tsx`: no RevenueCat login for a provisional session at start. Funnel list contains the new steps.

**Manual sandbox** (TestFlight + Play internal testing, test server, switch on there only):
1. Fresh sandbox Apple ID: welcome → yearly → kill the app → reopen → still on „Konto sichern“ → new address →
   confirmation mail with PDF → Face ID → push → car.
2. Same with Lifetime, and with a store coupon (iOS offer-code sheet, Android offer).
3. Android: pay, uninstall, reinstall → „Käufe wiederherstellen“ → „Konto sichern“ → one confirmation only.
4. Existing paying test customer on the same Apple ID / Google account taps „Kaufen“ on a fresh install → message +
   „Anmelden“; their sticker scan still alerts during and after.
5. E2 with an old unpaid test account's address; E3 with an ended-contract account's address.
6. Play „slow test card“ (pending payment): P survives, contract appears later, step follows.
7. App Review login through the new order; update the App Review notes (account needed for the core service and
   by law for the confirmation — Apple guideline 5.1.1(v) risk).

## 12. Open questions for the owner

**Decided by the owner on 2026-12-20: all five recommendations below are accepted** („Später“ opens the e-mail
sign-up; ship in 1.7.0 behind `signup.pay_first` (off), switch on after the sandbox run and the lawyer's answers to
§10 Q1–Q3, then compare the funnel for 14 days; E3 joins automatically after the code; Lifetime buyers who never
verify are kept indefinitely).

1. **What does „Später“ on the paywall do without an account?** Recommended: open today's e-mail sign-up
   (`/registrieren`), so browsing without a plan and the subscribe reminders keep working; no provisional account.
2. **Switch it on for everyone, or compare first?** Recommended: ship behind `signup.pay_first` (off), switch on in
   production after the sandbox run, compare the funnel for 14 days against the last 14 days (no per-install A/B:
   it would need an install id).
3. **E3 (address already has an account with history): join automatically?** Recommended: yes, after the code
   proved the mailbox; asking for another address instead would split one person into two accounts.
4. **Release order:** recommended: build in 1.7.0 with the switch off, switch on only after the lawyer answered
   §10 Q1–Q3; if the answers come late, nothing else waits.
5. **Paid but never verified Lifetime buyers:** keep them indefinitely (recommended, nothing personal is stored),
   or ask the lawyer for a cut-off and a store refund?

**Riskiest edge case:** an existing customer reinstalls, lands on the paywall and taps „Kaufen“ or
„Wiederherstellen“; the store and RevenueCat move their purchase to a throw-away provisional id, and today's
`takeOver` / `!sub` expiry would end the real account's contract and stop their sticker. §7.1 rules 1–4 prevent it;
test 4 in §11 proves it before the switch goes on.
