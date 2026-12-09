# Store coupons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers enter a ParkShield coupon in the app; the server checks it and the purchase runs as a native
App Store offer code (iOS, in-app sheet) or a Google Play offer / discounted product (Android), with redemptions,
revenue and commission tracked in Ops.

**Architecture:** One `promo_codes` row per coupon (channel `store`) on a global discount tier (`promo_tiers`).
`POST /v1/billing/promo/check` validates the coupon and writes a reservation; the app buys the tier's store
offer. RevenueCat's webhook keeps driving `store-sync` unchanged; after the commit it queues `promo.match`,
which attributes the purchase to the user's reservation (the stores only report the tier, design §14). Apple
custom codes exist **per tier and term**, created and rotated by a worker sweep through the App Store Connect
API. Everything sits behind the kill switch `promo.store_enabled` (default off).

**Tech Stack:** NestJS 12 + Kysely + PostgreSQL 18 (dbmate), Vitest integration tests (`test/harness.ts`),
Next.js 16 (ops, web), Expo SDK 58 + `react-native-purchases` 11.0.4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-store-coupons-design.md` (read §1, §5, §6, §9–§11, §14 before any
task).

## Global Constraints

- App First: no website checkout; purchases only through App Store / Google Play via RevenueCat.
- Keep `parkshield_yearly`, `parkshield_lifetime`, entitlement `parkshield_pro`, offering `default` unchanged.
- A coupon tracking failure never blocks, delays or undoes a store purchase or entitlement (matching runs in its
  own outbox job after `store-sync` committed).
- Never grant an entitlement from the client; entitlements come only from `store-sync` (RevenueCat subscriber).
- Every coupon has `max_redemptions` (no unlimited); one per customer by default.
- New customer = no `subscriptions` row with provider `stripe`, `app_store` or `play_store` and status other
  than `incomplete`, ever (refunded/withdrawn still count; `complimentary` does not).
- Hard rules (`AGENTS.md` §8): limits and switches in `app_settings` via `settings-registry.ts`; secrets hashed,
  the Apple code also encrypted (`FieldCrypto`, like decal codes); no personal data in logs; every ops action
  checks `promo.manage` and writes an audit entry; all UI text in `packages/i18n` (`de.ts` first, same key in
  `en.ts`).
- Every new outbox handler is idempotent (at-least-once delivery).
- Only production has `ASC_*`; every other environment uses the fake App Store Connect adapter.
- Prices: Annual 19,99 € (1999), Lifetime 29,99 € (2999); tier target prices from design §7/§8 (Apple
  Lifetime 25 % = 2249, Play Lifetime 25 % = 2199 shown from the store's own price string).
- Commit and push to `main` after every task that builds; keep `docs/handover.md` current in the same commit
  (CLAUDE.md). Commit messages via `git commit -F <file>` (PowerShell quoting trap).

## Review Focus

1. **The live app and existing customers**: with `promo.store_enabled` off, `/tarif` and `/abo` look and buy
   exactly as today (no coupon link, same prices) — Task 9 test `hides the coupon link when the API says off`.
2. **A purchase that arrives without a reservation** (leaked Apple code, modified Android client, reservation
   expired long ago): stored as `unattributed`, no commission, subscription untouched — Task 6 test
   `stores a discounted purchase without reservation as unattributed`.
3. **Replayed or reordered webhooks** (same event twice; `promo.match` running twice; refund before match):
   exactly one redemption per subscription, refund applied once — Task 6 tests `is idempotent` and
   `refund before match marks the later redemption refunded`.
4. **Two users racing for the last slot of a coupon**: never more live reservations + redemptions than
   `max_redemptions` — Task 5 test `the last slot goes to one user only`.
5. **A user who checks a coupon, cancels and comes back** (or switches coupon): the old reservation is released,
   the new one counts once, no `promo_exhausted` for their own slot — Task 5 test
   `re-checking the same coupon keeps one reservation`.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `db/migrations/20261218000000_store_coupons.sql` | new tables/columns, tier seed (Task 1) |
| `apps/api/src/promo/rules.ts` (+ `rules.test.ts`) | pure rules: code normalisation, coupon evaluation, money, Apple batches, tier lookup, reservation pick |
| `apps/api/src/providers/app-store-connect.ts` (+ test) | ASC API adapter (JWT ES256), fake, disabled |
| `apps/api/src/promo/apple-codes.service.ts` | per-tier Apple custom codes: current code, sweep (create/top-up/rotate), replace |
| `apps/api/src/promo/promo-check.service.ts`, `promo.controller.ts` | customer check / release, public campaign lookup |
| `apps/api/src/promo/promo-match.service.ts` | `promo.match` / `promo.refund` outbox handlers |
| `apps/api/src/promo/promo.module.ts` | wiring (imported by the public API, ops API and worker apps in `apps.ts`) |
| `apps/api/src/promo/promo.test.ts` | integration tests for check, match, refund, sweep |
| `apps/api/src/ops/promo.service.ts`, `ops-back-office.controller.ts` | ops create/edit/stats/CSV/tiers |
| `apps/ops/app/gutscheine/*` | ops UI |
| `apps/web/app/g/[code]/page.tsx`, `.well-known/apple-app-site-association/route.ts` | campaign page, universal link |
| `apps/mobile/src/lib/coupons.ts`, `src/components/coupon-field.tsx`, `src/app/app/gutschein/[code].tsx`, `src/components/subscription.tsx` | app flow |

---

### Task 1: Migration, generated types, settings and rate limits

**Files:**
- Create: `db/migrations/20261218000000_store_coupons.sql`
- Modify: `apps/api/src/db/types.generated.ts` (regenerated), `apps/api/src/ops/settings-registry.ts`,
  `apps/api/src/core/rate-limit.service.ts` (`RATE_LIMITS`)

**Interfaces:**
- Produces: tables `promo_tiers`, `promo_store_codes`, `promo_reservations`, `promo_link_clicks`; new columns on
  `promo_codes`, `promo_redemptions`; settings and rate-limit names below.

- [ ] **Step 1: Check existing data the migration constrains** — on the test server and production run
  `SELECT subscription_id, count(*) FROM promo_redemptions GROUP BY 1 HAVING count(*) > 1;`
  Expected: 0 rows (otherwise stop and report to the owner: the unique index below would fail).

- [ ] **Step 2: Write the migration** (`-- migrate:up` / `-- migrate:down`, down drops everything it added):

```sql
CREATE TABLE promo_tiers (
  term text NOT NULL CHECK (term IN ('year','lifetime')),
  pct smallint NOT NULL CHECK (pct IN (25,50,75)),
  enabled boolean NOT NULL DEFAULT false,
  apple_offer_type text NOT NULL CHECK (apple_offer_type IN ('subscription','iap')),
  apple_offer_name text NOT NULL,          -- reference name in App Store Connect = webhook offer_code
  apple_offer_id text,                      -- resolved by the sweep (Task 4)
  play_offer_id text,                       -- year: 'coupon-25'
  play_option_tag text,                     -- year: 'ps-coupon-25'
  play_product_id text,                     -- lifetime: 'parkshield_lifetime_c25'
  price_cents integer NOT NULL,             -- Apple target price (iOS display)
  renewal_cents integer,                    -- year: 1999
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (term, pct)
);
INSERT INTO promo_tiers (term,pct,enabled,apple_offer_type,apple_offer_name,play_offer_id,play_option_tag,play_product_id,price_cents,renewal_cents) VALUES
 ('year',25,true,'subscription','Coupon 25 Annual','coupon-25','ps-coupon-25',NULL,1499,1999),
 ('year',50,false,'subscription','Coupon 50 Annual','coupon-50','ps-coupon-50',NULL,999,1999),
 ('year',75,false,'subscription','Coupon 75 Annual','coupon-75','ps-coupon-75',NULL,499,1999),
 ('lifetime',25,true,'iap','Coupon 25 Lifetime',NULL,NULL,'parkshield_lifetime_c25',2249,NULL),
 ('lifetime',50,false,'iap','Coupon 50 Lifetime',NULL,NULL,'parkshield_lifetime_c50',1499,NULL),
 ('lifetime',75,false,'iap','Coupon 75 Lifetime',NULL,NULL,'parkshield_lifetime_c75',749,NULL);

ALTER TABLE promo_codes
  ADD COLUMN channel text NOT NULL DEFAULT 'stripe' CHECK (channel IN ('stripe','store')),
  ADD COLUMN tier_pct smallint,
  ADD COLUMN terms text[],
  ADD COLUMN valid_from timestamptz,
  ADD COLUMN one_per_customer boolean NOT NULL DEFAULT true,
  ADD COLUMN new_customers_only boolean NOT NULL DEFAULT false,
  ADD COLUMN campaign text,
  ADD COLUMN deactivated_at timestamptz,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT promo_store_shape CHECK (channel <> 'store' OR (tier_pct IN (25,50,75)
    AND cardinality(terms) > 0 AND terms <@ ARRAY['year','lifetime'] AND max_redemptions IS NOT NULL));

CREATE TABLE promo_store_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term text NOT NULL, pct smallint NOT NULL,
  apple_code_id text NOT NULL UNIQUE,
  code_enc bytea NOT NULL, code_hash bytea NOT NULL UNIQUE,
  number_of_codes integer NOT NULL,
  quarter text NOT NULL,                     -- '2026-Q4'
  expires_at timestamptz NOT NULL,
  active boolean NOT NULL DEFAULT true,
  replaced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (term, pct) REFERENCES promo_tiers (term, pct)
);

CREATE TABLE promo_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promo_code_id uuid NOT NULL REFERENCES promo_codes(id),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term text NOT NULL CHECK (term IN ('year','lifetime')),
  platform text NOT NULL CHECK (platform IN ('ios','android')),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','released','purchased')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX promo_reservations_live ON promo_reservations (promo_code_id, user_id, term)
  WHERE status = 'reserved';
CREATE INDEX promo_reservations_user ON promo_reservations (user_id, created_at DESC);

ALTER TABLE promo_redemptions DROP CONSTRAINT promo_redemptions_pkey;   -- check the real name first
ALTER TABLE promo_redemptions
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ALTER COLUMN promo_code_id DROP NOT NULL,
  ADD COLUMN user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN term text, ADD COLUMN platform text, ADD COLUMN tier_pct smallint,
  ADD COLUMN provider text, ADD COLUMN amount_cents integer, ADD COLUMN currency text,
  ADD COLUMN proceeds_cents integer, ADD COLUMN commission_cents integer,
  ADD COLUMN refunded_at timestamptz,
  ADD COLUMN match text NOT NULL DEFAULT 'stripe' CHECK (match IN ('stripe','reservation','unattributed'));
CREATE UNIQUE INDEX promo_redemptions_subscription ON promo_redemptions (subscription_id);

CREATE TABLE promo_link_clicks (
  promo_code_id uuid NOT NULL REFERENCES promo_codes(id) ON DELETE CASCADE,
  day date NOT NULL, clicks integer NOT NULL DEFAULT 0,
  PRIMARY KEY (promo_code_id, day)
);
```

- [ ] **Step 3: Apply and check** — Run: `npm run db:migrate && npm run db:check && npm run db:types`
  Expected: all succeed; `types.generated.ts` now has `PromoTiers`, `PromoStoreCodes`, `PromoReservations`,
  `PromoLinkClicks`.

- [ ] **Step 4: Settings** — add to `SETTINGS` (group `limits` unless noted):
  `promo.store_enabled` (group `general`, `bool`, default `false`, `killSwitch: true`),
  `promo.reservation_minutes` `int(5,1440)` 30, `promo.match_grace_minutes` `int(30,10080)` 1440,
  `promo.apple_quota_per_quarter` `int(0,1_000_000)` 10000, `promo.apple_batch_size` `int(500,25000)` 1000,
  `promo.apple_topup_ratio_pct` `int(10,100)` 80, `promo.leak_alert_count` `int(1,10000)` 10,
  `promo.store_fee_pct` `int(0,50)` 15, `promo.vat_pct` `int(0,30)` 19.
  Rate limits: `'promo.check_user': { max: 10, windowSeconds: 3600 }`,
  `'promo.public_ip': { max: 60, windowSeconds: 3600 }`.

- [ ] **Step 5: Run** `npm run typecheck && npx vitest run src/ops --root apps/api` — Expected: PASS (the settings
  registry tests check bounds and defaults).

- [ ] **Step 6: Commit** — `feat(coupons): schema, tiers, settings for store coupons` (+ handover note).

---

### Task 2: Pure rules

**Files:**
- Create: `apps/api/src/promo/rules.ts`, `apps/api/src/promo/rules.test.ts`

**Interfaces:**
- Produces:
  - `type Term = 'year' | 'lifetime'`; `type Platform = 'ios' | 'android'`
  - `type PromoError = 'promo_invalid' | 'promo_expired' | 'promo_not_yet_valid' | 'promo_inactive' | 'promo_exhausted' | 'promo_used' | 'promo_not_new_customer' | 'promo_unavailable'`
  - `normalizeCode(raw: string): string` — trim, remove inner spaces, upper-case.
  - `STORE_CODE_RE = /^[A-Z0-9]{3,40}$/`
  - `interface CouponState { channel: 'stripe'|'store'; active: boolean; validFrom: Date|null; validUntil: Date|null; maxRedemptions: number; taken: number; terms: Term[]; newCustomersOnly: boolean; onePerCustomer: boolean }` (`taken` = redemptions + live reservations of **other** users)
  - `interface CustomerState { hasPaidPlan: boolean; redeemedThis: boolean }`
  - `evaluateCoupon(c: CouponState | null, who: CustomerState, enabledTerms: Term[], storeEnabled: boolean, now: Date): { ok: true; terms: Term[] } | { ok: false; error: PromoError }`
  - `proceedsCents(amountCents: number, vatPct: number, storeFeePct: number): number`
  - `commissionCents(proceeds: number, commissionPct: number | null): number`
  - `APPLE_BATCH_SIZES = [500,1000,1500,2000,2500,5000,7500,10000,15000,20000,25000] as const`
  - `appleBatch(wanted: number, quotaLeft: number): number | null`
  - `needsTopUp(numberOfCodes: number, used: number, ratioPct: number): boolean`
  - `quarterOf(d: Date): string`
  - `interface TierRow { term: Term; pct: number; enabled: boolean; appleOfferName: string; playOfferId: string|null; playProductId: string|null }`
  - `tierOfPurchase(p: { store: 'app_store'|'play_store'; productId: string; offerCode: string|null }, tiers: TierRow[]): { term: Term; pct: number } | null`
  - `interface ReservationRow { id: string; promoCodeId: string; term: Term; platform: Platform; pct: number; createdAt: Date; expiresAt: Date; status: 'reserved'|'released'|'purchased' }`
  - `pickReservation(rows: ReservationRow[], want: { term: Term; pct: number; platform: Platform }, purchasedAt: Date, graceMinutes: number): ReservationRow | null`

- [ ] **Step 1: Write the failing tests** (`rules.test.ts`), one `it` each:

```ts
expect(normalizeCode(' alex 25 ')).toBe('ALEX25');
// evaluateCoupon — order of checks is the order of these cases:
evaluateCoupon(null, who, ['year'], true, now)            // { ok:false, error:'promo_invalid' }
evaluateCoupon({ ...c, channel: 'stripe' }, …)            // 'promo_invalid'
evaluateCoupon(c, who, ['year'], false, now)              // 'promo_unavailable'
evaluateCoupon({ ...c, active: false }, …)                 // 'promo_inactive'
evaluateCoupon({ ...c, validFrom: tomorrow }, …)           // 'promo_not_yet_valid'
evaluateCoupon({ ...c, validUntil: now }, …)               // 'promo_expired' (end is exclusive)
evaluateCoupon(c, { ...who, redeemedThis: true }, …)       // 'promo_used'
evaluateCoupon({ ...c, onePerCustomer: false }, { ...who, redeemedThis: true }, …) // ok
evaluateCoupon({ ...c, newCustomersOnly: true }, { ...who, hasPaidPlan: true }, …) // 'promo_not_new_customer'
evaluateCoupon({ ...c, maxRedemptions: 5, taken: 5 }, …)   // 'promo_exhausted'
evaluateCoupon({ ...c, terms: ['lifetime'] }, who, ['year'], true, now) // 'promo_unavailable'
evaluateCoupon({ ...c, terms: ['year','lifetime'] }, who, ['year'], true, now) // { ok:true, terms:['year'] }
expect(proceedsCents(1499, 19, 15)).toBe(1071);
expect(proceedsCents(2999, 19, 15)).toBe(2142);
expect(commissionCents(1071, 20)).toBe(214);
expect(commissionCents(1071, null)).toBe(0);
expect(appleBatch(1000, 10000)).toBe(1000);
expect(appleBatch(1200, 10000)).toBe(1500);
expect(appleBatch(1000, 700)).toBe(500);
expect(appleBatch(1000, 400)).toBeNull();
expect(needsTopUp(1000, 799, 80)).toBe(false);
expect(needsTopUp(1000, 800, 80)).toBe(true);
expect(quarterOf(new Date('2026-12-09T20:00:00Z'))).toBe('2026-Q4');
expect(tierOfPurchase({ store:'play_store', productId:'parkshield_yearly:yearly', offerCode:'coupon-25' }, tiers)).toEqual({ term:'year', pct:25 });
expect(tierOfPurchase({ store:'play_store', productId:'parkshield_lifetime_c25', offerCode:null }, tiers)).toEqual({ term:'lifetime', pct:25 });
expect(tierOfPurchase({ store:'app_store', productId:'parkshield_yearly', offerCode:'Coupon 25 Annual' }, tiers)).toEqual({ term:'year', pct:25 });
expect(tierOfPurchase({ store:'app_store', productId:'parkshield_yearly', offerCode:null }, tiers)).toBeNull();
// pickReservation: newest matching row with createdAt <= purchasedAt <= expiresAt + grace; status reserved
// or released (a cancel in the sheet followed by a pending payment still counts); never 'purchased';
// other pct/term/platform ignored.
```

- [ ] **Step 2: Run** `cd apps/api && npx vitest run src/promo/rules.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement `rules.ts`** with the signatures above. `appleBatch`: smallest allowed size ≥ `wanted`
  that is ≤ `quotaLeft`, else the largest allowed size ≤ `quotaLeft`, else `null`. `proceedsCents`:
  `Math.round(amount / (1 + vat/100) * (1 - fee/100))`.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(coupons): pure coupon rules`.

---

### Task 3: App Store Connect adapter

**Files:**
- Create: `apps/api/src/providers/app-store-connect.ts`, `apps/api/src/providers/app-store-connect.test.ts`
- Modify: `apps/api/src/providers/ports.ts`, `apps/api/src/providers/providers.module.ts`,
  `apps/api/src/config/env.ts`

**Interfaces:**
- Produces (in `ports.ts`):
  - `export const APP_STORE_CODES = Symbol('APP_STORE_CODES')`
  - `type AppleOfferType = 'subscription' | 'iap'`
  - `interface AppStoreCodes { readonly available: boolean; findOfferId(type: AppleOfferType, name: string): Promise<string | null>; createCustomCode(i: { type: AppleOfferType; offerId: string; code: string; numberOfCodes: number; expiresOn: string /* YYYY-MM-DD */ }): Promise<{ id: string }>; deactivateCustomCode(type: AppleOfferType, id: string): Promise<void> }`
- Env (optional, default `''`): `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY` (one line, `\n`-escaped),
  `ASC_APP_ID`; `ASC_SUBSCRIPTION_ID` default `'6838108569'`, `ASC_IAP_ID` default `'6839814481'`. Production
  starts without them (not in the „refuses fakes“ list).

- [ ] **Step 1: Failing tests** — `AscCodes` with a stubbed `fetch`:
  - `findOfferId('subscription','Coupon 25 Annual')` calls `GET /v1/subscriptions/6838108569/offerCodes`, returns
    the id of the item whose `attributes.name` matches; `'iap'` calls `GET /v2/inAppPurchases/6839814481/offerCodes`.
  - `createCustomCode({type:'subscription', …})` POSTs `/v1/subscriptionOfferCodeCustomCodes` with
    `data.type 'subscriptionOfferCodeCustomCodes'`, attributes `{ customCode, numberOfCodes, expirationDate }`,
    relationship `offerCode: { data: { type: 'subscriptionOfferCodes', id } }`; `'iap'` uses
    `inAppPurchaseOfferCodeCustomCodes` / `inAppPurchaseOfferCodes`.
  - `deactivateCustomCode` PATCHes `/v1/<type>/<id>` with `attributes: { active: false }`.
  - The `Authorization` header is `Bearer <JWT>` whose header has `alg ES256`, `kid` = key id and payload
    `aud 'appstoreconnect-v1'`, `exp - iat === 600` (test key generated with `generateKeyPairSync('ec', { namedCurve: 'P-256' })`).
  - A non-2xx answer throws an error whose message contains the status and Apple's `errors[0].code`, never the key.
  - `FakeAppStoreCodes` stores codes in memory (`codes(): {id, code, active}[]` for tests); `DisabledAppStoreCodes.available === false` and every method throws.
- [ ] **Step 2: Run** `npx vitest run src/providers/app-store-connect.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `AscCodes`, `FakeAppStoreCodes`, `DisabledAppStoreCodes`. JWT and request bodies as in
  `infra/single/asc-coupon-probe.mjs` (proven on production). Wiring: `fakeProviders(env)` gets
  `asc: !env.ASC_KEY_ID`; factory → `AscCodes` with keys, else `FakeAppStoreCodes` in test environments, else
  `DisabledAppStoreCodes`.
- [ ] **Step 4: Run** the test and `npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(coupons): App Store Connect custom-code adapter`.

---

### Task 4: Apple tier codes (current code, sweep, replace)

**Files:**
- Create: `apps/api/src/promo/apple-codes.service.ts`, `apps/api/src/promo/promo.module.ts`
- Modify: `apps/api/src/apps.ts` (import `PromoModule` in the public API, ops API and worker apps),
  `apps/api/src/worker/worker.bootstrap.ts` (scheduler job)
- Test: `apps/api/src/promo/promo.test.ts` (new, `describe('apple codes')`)

**Interfaces:**
- Consumes: `APP_STORE_CODES`, `appleBatch`, `needsTopUp`, `quarterOf`, `CRYPTO`/`FieldCrypto`, `SettingsService`.
- Produces: `class AppleCodesService { currentCode(term: Term, pct: number): Promise<string | null>; sweep(now?: Date): Promise<void>; replace(term: Term, pct: number, staffUserId: string): Promise<void>; status(): Promise<AppleTierStatus[]> }`
  with `interface AppleTierStatus { term: Term; pct: number; enabled: boolean; activeCodes: number; numberOfCodes: number; used: number; expiresAt: Date | null; quarterUsed: number; quarterQuota: number; unattributedToday: number }`.

Rules (my calls, from design §6): code string `PS` + (`A` year | `L` lifetime) + pct + `randomCrockford(10)`
(e.g. `PSA25K3Q9X2M4AB`); `expiresOn` = today + 90 days; `used` of a code = iOS redemptions of its tier and term
created at or after the code's `created_at`; the sweep (every 10 min, `scheduler.every({ name:
'promo.apple_codes', everyMs: 10 * 60_000, quiet: true })`) does, per **enabled** tier: resolve
`apple_offer_id` by name if null; create a batch when there is no active unexpired code, when `needsTopUp`, or
when the newest code expires within 14 days; mark codes with `expires_at < now` inactive. Batch size =
`appleBatch(promo.apple_batch_size, quota − sum(number_of_codes of this quarter))`; `null` → log
`promo apple quota exhausted` (term, pct only) and skip. The sweep does nothing while `promo.store_enabled` is
off or `available` is false. `replace`: deactivate every active code of the tier at Apple and locally
(`replaced_at = now()`), create one new batch, audit `promo.apple_code_replace` (`{term, pct}`).
**Test server (Apple sandbox):** Apple accepts only sandbox codes there (design §10). Rows whose
`apple_code_id` starts with `manual:` (entered in Ops, Task 7) win in `currentCode`, and the sweep skips a tier
that has an active manual code; a manual code is one-time use (`number_of_codes 1`) and goes inactive once a
redemption of its tier is matched after it was handed out.

- [ ] **Step 1: Failing tests** (fake ASC, `setSetting(h,'promo.store_enabled',true)`):
  - `sweep creates one code per enabled tier` → 2 rows (year 25, lifetime 25), `number_of_codes 1000`,
    `quarter '2026-Q4'`-style, fake has 2 active codes; `currentCode('year',25)` starts with `PSA25`.
  - `sweep is idempotent` → second run creates nothing.
  - `tops up at 80 %` → insert 800 iOS redemptions rows for year 25 → sweep adds a second code; `currentCode`
    returns the newer one.
  - `respects the quarterly quota` → `promo.apple_quota_per_quarter` 1500 with 1000 used → next batch is 500;
    with 1200 used → none, log line asserted.
  - `does nothing when switched off`.
  - `replace deactivates the old code at Apple and creates a new one` + audit row `promo.apple_code_replace`.
  - The plain code is stored only encrypted + hashed (`code_enc` ≠ code bytes).
  - `a manual sandbox code wins and is used once` → insert a `manual:` row → `currentCode` returns it; the
    sweep creates nothing for that tier; after one matched iOS redemption it is inactive.
- [ ] **Step 2: Run** `npx vitest run src/promo/promo.test.ts -t "apple codes"` — Expected: FAIL.
- [ ] **Step 3: Implement** `AppleCodesService` and `PromoModule`; register the sweep in the worker.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(coupons): per-tier Apple custom codes with top-up and rotation`.

---

### Task 5: Customer check, release and campaign lookup (API)

**Files:**
- Create: `apps/api/src/promo/promo-check.service.ts`, `apps/api/src/promo/promo.controller.ts`
- Modify: `apps/api/src/promo/promo.module.ts`, `apps/api/src/security/routes.test.ts` (`PUBLIC` entry),
  `apps/api/src/profile/profile.controller.ts` (app config)
- Test: `apps/api/src/promo/promo.test.ts` (`describe('check')`)

**Interfaces:**
- Consumes: `evaluateCoupon`, `normalizeCode`, `AppleCodesService.currentCode`, `BillingService.liveSubscription`,
  `RateLimitService.enforce`.
- Produces:
  - `POST /v1/billing/promo/check` (SessionGuard) body `{ code: string; platform: 'ios'|'android' }` →
    `200 { code: string; pct: number; reservedUntil: string; offers: CouponOffer[] }` with
    `type CouponOffer = { term: 'year'|'lifetime'; priceCents: number; renewalCents: number | null } & ({ platform: 'android'; android: { kind: 'option'; tag: string } | { kind: 'product'; productId: string } } | { platform: 'ios'; ios: { appleCode: string } })`;
    errors `409 { error: PromoError | 'already_subscribed' }`; `429` from the rate limit `promo.check_user`.
  - `POST /v1/billing/promo/release` (SessionGuard) body `{ code: string }` → `200 { ok: true }` (idempotent;
    sets the user's live reservations of that coupon `released`). (Design §10 said `DELETE …/reservation`; a
    POST with a body is my call — DELETE bodies are unreliable through proxies.)
  - `GET /v1/promo/public/:code` (public, `promo.public_ip`) → `200 { code, pct, terms: Term[] }` or
    `404 { error: 'promo_invalid' }`; counts one click per call into `promo_link_clicks` (today, UTC). Only
    active, in-date `store` coupons; no reservation, no user data. Registry entry:
    `'GET /v1/promo/public/:code': { kind: 'rate', limits: ['promo.public_ip'] }`.
- `PromoCheckService.check(userId, code, platform)`: inside one transaction `SELECT … FOR UPDATE` on the coupon
  row; `taken` = redemptions (not refunded… refunded still count, design §6) + live reservations
  (`status='reserved' AND expires_at > now()`) of other users; `redeemedThis` = a redemption of this user and
  coupon; `hasPaidPlan` per Global Constraints; `enabledTerms` = terms whose tier (`coupon.tier_pct`) is
  enabled **and**, for iOS, `currentCode` exists. On success upsert one reservation per offered term (release the
  user's other live reservations first — one coupon at a time), `expires_at = now() + promo.reservation_minutes`.

- `GET /v1/app/config` (`profile/profile.controller.ts`) adds `couponsEnabled: boolean` = `promo.store_enabled`.

- [ ] **Step 1: Failing tests:**
  - `app config reports couponsEnabled from the kill switch`.
  - `returns the Android offer for a valid coupon` → `offers` = year `{ priceCents:1499, renewalCents:1999, android:{kind:'option', tag:'ps-coupon-25'} }` and lifetime `{ priceCents:2249, android:{kind:'product', productId:'parkshield_lifetime_c25'} }`; one reservation per term.
  - `returns the Apple code on iOS` → `ios.appleCode` equals `AppleCodesService.currentCode('year',25)`.
  - each `PromoError` once through the endpoint (invalid, inactive, not yet valid, expired, used, not new customer, exhausted, unavailable when the kill switch is off, unavailable on iOS when no Apple code exists).
  - `already_subscribed` for a user with a live subscription.
  - `the last slot goes to one user only` → `max_redemptions 1`, two users call `check` concurrently
    (`Promise.all`) → exactly one 200 and one `promo_exhausted`.
  - `re-checking the same coupon keeps one reservation` and does not count the user's own reservation as taken.
  - `checking another coupon releases the first`.
  - `release` → reservation `released`; second call still 200.
  - `public lookup counts a click and hides inactive coupons`.
  - rate limit: 11th check in an hour → 429.
- [ ] **Step 2: Run** `npx vitest run src/promo/promo.test.ts -t check` — Expected: FAIL.
- [ ] **Step 3: Implement** service, controller, module wiring, registry entry.
- [ ] **Step 4: Run** the tests and `npx vitest run src/security` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(coupons): coupon check, reservations and campaign lookup`.

---

### Task 6: Matching purchases and refunds

**Files:**
- Create: `apps/api/src/promo/promo-match.service.ts`
- Modify: `apps/api/src/billing/store-sync.service.ts` (`RcEvent` + `purchased_at_ms`, `SyncHint.purchase`,
  queue after commit), `apps/api/src/worker/worker.bootstrap.ts` (register topics),
  `apps/api/src/billing/contract-confirmation.ts` (discounted first year, design §6 „Legal“)
- Test: `apps/api/src/promo/promo.test.ts` (`describe('match')`), `apps/api/src/billing/store.test.ts` (one case)

**Interfaces:**
- Consumes: `tierOfPurchase`, `pickReservation`, `proceedsCents`, `commissionCents`.
- Produces:
  - `SyncHint.purchase?: { store: 'app_store'|'play_store'; productId: string; offerCode: string | null; amount: number | null; currency: string | null; purchasedAt: string }` — set in `receive()` only for
    `INITIAL_PURCHASE` and `NON_RENEWING_PURCHASE` (amount = `price_in_purchased_currency`, `purchasedAt` from
    `purchased_at_ms`).
  - `PROMO_MATCH_TOPIC = 'promo.match'`, payload `{ subscriptionId: string; userId: string } & SyncHint['purchase']`;
    queued by `sync()` **after** the transaction when `hint.purchase` is set and the subscription id
    (`created ?? existing`) is known. `PROMO_REFUND_TOPIC = 'promo.refund'`, payload `{ subscriptionId }`, queued
    when `result.refunded`.
  - `PromoMatchService.match(p): Promise<'matched' | 'unattributed' | 'skipped'>` — `skipped` when
    `tierOfPurchase` is null or a redemption for the subscription exists; otherwise insert one redemption
    (`ON CONFLICT (subscription_id) DO NOTHING`) with `match 'reservation'` (+ coupon, reservation →
    `purchased`) or `'unattributed'` (no coupon, commission 0). `amount_cents = round(amount*100)`; proceeds and
    commission only for `currency === 'EUR'`, else `null`. Commission % from the coupon's partner.
    After an `unattributed` insert: count today's unattributed redemptions of that tier+term+platform; when it
    reaches `promo.leak_alert_count`, `logger.warn({ term, pct, platform, count }, 'promo leak alert')` once per
    day (Valkey `SET NX` key `promo:leak:<term>:<pct>:<platform>:<day>`).
  - `PromoMatchService.refund(subscriptionId): Promise<void>` — sets `refunded_at = coalesce(refunded_at, now())`;
    when no redemption exists yet, store nothing (the later `match` reads `subscriptions.refunded_at` and copies it).

- [ ] **Step 1: Failing tests:**
  - `matches an Android Annual coupon purchase to the reservation` (check → fake store subscriber → webhook
    `INITIAL_PURCHASE` with `offer_code 'coupon-25'`, `price_in_purchased_currency 14.99`, `currency 'EUR'` →
    run outbox) → redemption `{ match:'reservation', term:'year', platform:'android', tier_pct:25, amount_cents:1499, proceeds_cents:1071, commission_cents: 214 }` with a 20 % partner; reservation `purchased`.
  - `matches an iOS purchase by the offer name` (`offer_code 'Coupon 25 Annual'`).
  - `matches a Lifetime product purchase` (`product_id 'parkshield_lifetime_c25'`, no offer code).
  - `matches a pending purchase after the reservation expired` (purchasedAt within grace) and
    `does not match after the grace period` → `unattributed`.
  - `stores a discounted purchase without reservation as unattributed` — and the subscription row is active and
    unchanged.
  - `ignores normal purchases, renewals and transfers` → no redemption rows.
  - `is idempotent` (same webhook twice; `match` called twice) → one row.
  - `refund marks the redemption refunded` and `refund before match marks the later redemption refunded`.
  - `a failing match never fails the sync` — stub `PromoMatchService.match` to throw: `store.sync` handler still
    marks the event processed and the subscription active (the failure stays in the `promo.match` outbox row).
  - `logs one leak alert per day` at the threshold.
  - `contract confirmation of a discounted Annual names the renewal price` — a store `year` contract with
    `store_price_cents` below `prices.store_year_cents` gets the line „14,99 € im ersten Jahr inkl. MwSt.,
    danach 19,99 € pro Jahr“ (DE) / „€14.99 for the first year incl. VAT, then €19.99 per year“ (EN) in the
    mail and the PDF; a full-price contract is unchanged (`contract-confirmation.test.ts`).
- [ ] **Step 2: Run** `npx vitest run src/promo/promo.test.ts -t match` — Expected: FAIL.
- [ ] **Step 3: Implement**; keep `couponProbe` logging as is.
- [ ] **Step 4: Run** `npx vitest run src/promo src/billing` — Expected: PASS (existing store tests unchanged).
- [ ] **Step 5: Commit** — `feat(coupons): attribute store purchases and refunds to coupons`.

---

### Task 7: Ops API

**Files:**
- Modify: `apps/api/src/ops/promo.service.ts`, `apps/api/src/ops/ops-back-office.controller.ts`
- Test: `apps/api/src/ops/ops-tools.test.ts` (or new `apps/api/src/ops/promo.test.ts`)

**Interfaces:**
- Consumes: `AppleCodesService.status/replace`, `normalizeCode`, `STORE_CODE_RE`.
- Produces (all `@RequirePermission('promo.manage')`, every write audited):
  - `POST /ops/v1/promo-codes/store` body `{ code?: string; tierPct: 25|50|75; terms: Term[]; maxRedemptions: number (1..1_000_000); validFrom?: Date; validUntil?: Date; onePerCustomer?: boolean; newCustomersOnly?: boolean; partnerId?: uuid|null; campaign?: string (≤ 80) }` → `201 { id, code }`; missing `code` → `randomCrockford(8)`; errors `promo_exists`, `code_format`, `partner_not_found`, `dates_order`. Audit `promo.create` with `{ code, channel:'store', tierPct, terms, maxRedemptions }`.
  - `PATCH /ops/v1/promo-codes/:id` (store only) — same fields except `code`/`tierPct`/`terms`; `maxRedemptions` ≥ current redemptions (`limit_below_used`). Audit `promo.update` with the changed field names and values.
  - `POST /ops/v1/promo-codes/:id/activate`; existing `…/deactivate` also sets `deactivated_at` and releases live reservations (store coupons; the Stripe branch unchanged). Audit `promo.activate` / `promo.deactivate`.
  - `GET /ops/v1/promo-codes` adds per row `channel, tierPct, terms, validFrom, campaign, onePerCustomer, newCustomersOnly, reserved` (live reservations).
  - `GET /ops/v1/promo-codes/:id/stats` → `{ redemptions, refunded, revenueCents, proceedsCents, commissionCents, byTerm: Record<Term, number>, byPlatform: Record<Platform, number>, clicks: { day: string; clicks: number }[] }` (refunded excluded from money sums). Audit `promo.read`.
  - `GET /ops/v1/promo-codes/:id/redemptions.csv` — columns `date;term;platform;amount;currency;proceeds;commission;refunded;match`, no user data. Audit `promo.export`.
  - `GET /ops/v1/promo-tiers` → `AppleTierStatus[]` joined with tier rows (prices, Play ids). Audit `promo.read`.
  - `PATCH /ops/v1/promo-tiers/:term/:pct` body `{ enabled: boolean }` → audit `promo.tier` `{term,pct,enabled}`.
  - `POST /ops/v1/promo-tiers/:term/:pct/replace-code` → `AppleCodesService.replace`.
  - `POST /ops/v1/promo-tiers/:term/:pct/manual-code` body `{ code: string }` — **only when
    `isTestEnvironment(env)`** (404 otherwise): stores an Apple sandbox code as `manual:<uuid>` row
    (`number_of_codes 1`, `expires_at` +30 days). Audit `promo.apple_code_manual` (`{term, pct}`, never the code).

- [ ] **Step 1: Failing tests** — one per endpoint: happy path, the permission (`support` staff → 403), the audit
  row (filter by this run's entity id), and the listed errors; `stats` sums exclude refunded rows; CSV has no
  e-mail/name/id column.
- [ ] **Step 2: Run** — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run src/ops` — PASS.
- [ ] **Step 5: Commit** — `feat(coupons): ops API for store coupons and tiers`.

---

### Task 8: Ops UI `/gutscheine`

**Files:**
- Modify: `apps/ops/app/gutscheine/page.tsx`, `apps/ops/app/gutscheine/promos.tsx`
- Create: `apps/ops/app/gutscheine/[id]/page.tsx` (detail), `apps/ops/app/gutscheine/tiers.tsx`
- Modify: `packages/i18n/src/messages/de.ts`, `en.ts` (`ops.promo.*`)
- Test: `e2e/tests/store-coupons.spec.ts` (ops part)

**Interfaces:** Consumes the Task 7 endpoints.

Content: list (search by code, filters active / expired / partner / campaign / tier), „Neuer Gutschein“ form
(code or „zufällig“, tier, terms checkboxes, limit, from/until, one per customer, new customers only, partner,
campaign), detail page (stats, edit, activate/deactivate, CSV link, campaign link `https://park-shield.de/g/<CODE>`
with a QR code from the existing `qrcode` dependency of the ops app — reuse what `/lager` uses), tier panel (on/off
per tier, Apple code state: batch, used, expires, quarter use of quota, „Code ersetzen“ with a confirm dialog,
unattributed today with a warning at ≥ `promo.leak_alert_count`; in test environments a field „Sandbox-Code eintragen“ per tier, Task 7). Legacy Stripe promos stay listed read-only.

- [ ] **Step 1: Failing E2E** (`staffBrowser()`, `expectAccessible(page)` on list, form and detail): create a store
  coupon `E2E25` → appears in the list; open detail → stats 0; deactivate → status „inaktiv“; tier panel shows
  year 25 and lifetime 25 enabled.
- [ ] **Step 2: Run** `cd e2e && npx playwright test tests/store-coupons.spec.ts` (dev stack running) — FAIL.
- [ ] **Step 3: Implement** + i18n keys (de first, same keys in en; parity test).
- [ ] **Step 4: Run** the E2E and `npm run lint && npm run typecheck` — PASS.
- [ ] **Step 5: Commit** — `feat(coupons): ops pages for store coupons`.

---

### Task 9: App coupon flow

**Files:**
- Create: `apps/mobile/src/lib/coupons.ts` (+ `coupons.test.ts`), `apps/mobile/src/components/coupon-field.tsx`
  (+ test), `apps/mobile/src/app/app/gutschein/[code].tsx`
- Modify: `apps/mobile/src/components/subscription.tsx`, `apps/mobile/package.json` (`expo-clipboard`, via
  `npx expo install expo-clipboard` in `apps/mobile`), `apps/mobile/app.config.ts` (`version: '1.3.0'` — native
  module), `apps/mobile/src/app/coupon-poc.tsx` + `src/lib/coupon-poc.ts` (delete), `packages/i18n` (`coupon.*`)

**Interfaces:**
- Consumes: Task 5 endpoints; `loginPurchases`, `isStoreBillingAvailable` from `lib/purchases.ts`.
- Produces (`lib/coupons.ts`):
  - `type CouponOffer` and `type CouponCheck` mirroring Task 5 (`{ code; pct; reservedUntil; offers }`).
  - `checkCoupon(code: string): Promise<CouponCheck>` (platform from `Platform.OS`; throws `ApiError` with the
    `error` code).
  - `releaseCoupon(code: string): Promise<void>` (never throws).
  - `buyCoupon(offer: CouponOffer, appUserId: string): Promise<'purchased' | 'canceled' | 'sheet_opened'>` —
    Android option: `getProducts(['parkshield_yearly'], SUBSCRIPTION)` → option whose `tags` include `tag` →
    `purchaseSubscriptionOption`; Android product: `getProducts([productId], NON_SUBSCRIPTION)` →
    `purchaseStoreProduct`; iOS: `Clipboard.setStringAsync(appleCode)` → `presentCodeRedemptionSheet()` →
    `'sheet_opened'` (the result comes through `/v1/billing/store/sync`). `userCancelled` → `'canceled'`.
  - `pendingCoupon` store: `setPendingCoupon(code)`, `takePendingCoupon(): string | null` (memory only).

UI (design §11, exact German copy in `de.ts`, English in `en.ts`):
- `coupon.link` „Gutscheincode?“, `coupon.label` „Gutscheincode“, `coupon.check` „Prüfen“,
  `coupon.applied` „{code} · {pct} % Rabatt“, `coupon.remove` „Entfernen“,
  `coupon.yearPrice` „{price} im ersten Jahr, danach {renewal} / Jahr“, `coupon.lifetimePrice`
  „{price} statt {full}“, `coupon.iosBuy` „Mit Apple-Code kaufen“, `coupon.iosCodeTitle` „Ihr Apple-Code“,
  `coupon.iosCopied` „Kopiert“, `coupon.iosHint` „Im nächsten Fenster einfügen und bestätigen“,
  `coupon.iosContinue` „Weiter zu Apple“, and one text per error:
  `promo_invalid` „Diesen Gutschein gibt es nicht.“, `promo_expired` „Dieser Gutschein ist abgelaufen.“,
  `promo_not_yet_valid` „Dieser Gutschein gilt noch nicht.“, `promo_inactive` „Dieser Gutschein ist nicht mehr
  aktiv.“, `promo_exhausted` „Dieser Gutschein ist schon vergeben.“, `promo_used` „Sie haben diesen Gutschein
  schon eingelöst.“, `promo_not_new_customer` „Dieser Gutschein gilt nur für Neukunden.“, `promo_unavailable`
  „Dieser Gutschein ist gerade nicht verfügbar.“
- `subscription.tsx`: the link shows only when `store` is true and `GET /v1/app/config` reports
  `couponsEnabled` (add the field there from `promo.store_enabled`). With a coupon applied: Android prices from
  the store (option `pricingPhases[0].price.formatted`, product `priceString`), iOS from `priceCents`; the
  normal buy buttons call `prepare` then `buyCoupon`; iOS shows the code step (code large, „Kopiert“, hint,
  „Weiter zu Apple“) before the sheet. Terms not in `offers` show the normal price and buy without coupon.
  „Entfernen“ and leaving the screen call `releaseCoupon`. After `'sheet_opened'` / `'purchased'` the existing
  `confirm(syncStore)` polling runs. The Stripe fallback promo field (`!store`) stays as it is.
- `app/app/gutschein/[code].tsx`: `setPendingCoupon(code)` then `router.replace` to `/abo` when signed in with
  a plan screen reachable, else `/tarif`; the subscription component pre-fills and checks a pending coupon once.

- [ ] **Step 1: Failing Jest tests:** `coupons.test.ts` (mocked `react-native-purchases`, `expo-clipboard`):
  picks the option by tag; buys the product; iOS copies then opens the sheet; cancel → `'canceled'`.
  `coupon-field.test.tsx`: shows the error text for `promo_used`; „Entfernen“ calls `releaseCoupon`;
  `hides the coupon link when the API says off`; with an applied year offer shows „14,99 € im ersten Jahr,
  danach 19,99 € / Jahr“.
- [ ] **Step 2: Run** `npm --prefix apps/mobile test` — Expected: FAIL.
- [ ] **Step 3: Implement**; delete the PoC screen and helper.
- [ ] **Step 4: Run** `npm --prefix apps/mobile test && npm --prefix apps/mobile run typecheck` and the i18n
  parity test — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(coupons): coupon field and store purchase in the app (1.3.0)`.

---

### Task 10: Campaign page and universal link

**Files:**
- Create: `apps/web/app/g/[code]/page.tsx`
- Modify: `apps/web/app/.well-known/apple-app-site-association/route.ts` (path `/app/gutschein/*`),
  `infra/single/Caddyfile*` (`/g/*` reachable on the public domain block), `packages/i18n` (`campaign.*`)
- Test: `e2e/tests/store-coupons.spec.ts` (web part)

Page (server-rendered, no cookies, no tracking): calls `GET /v1/promo/public/:code`; shows the code large with a
copy button, „{pct} % Rabatt auf ParkShield“, which plans, the App Store / Google Play badges (existing
component of `/app`), „In der App unter ‚Gutscheincode?‘ eingeben“, and „In der App öffnen“ linking to
`https://park-shield.de/app/gutschein/<CODE>`; unknown/inactive code → „Diesen Gutschein gibt es nicht.“ with
the store badges. `noindex`.

- [ ] **Step 1: Failing E2E:** `/g/E2E25` shows the code and „25 % Rabatt“, passes `expectAccessible`, no
  horizontal scroll at 320 px; `/g/NOPE` shows the not-found text; the AASA JSON contains `/app/gutschein/*`.
- [ ] **Step 2–4:** run (FAIL) → implement → run (PASS) with `npm run lint && npm run typecheck`.
- [ ] **Step 5: Commit** — `feat(coupons): campaign page and app link`.

---

### Task 11: Release preparation (no code)

**Files:**
- Modify: `docs/handover.md`, `docs/status.md`, `LEGAL_REVIEW.md` (new section: first-year and renewal price
  before purchase and in the contract confirmation, PAngV / § 312j BGB), `docs/store-listing.md` (App Review
  notes text), `docs/test-guide.md` (coupon test cases)

- [ ] **Step 1:** Write the App Review notes for 1.3.0 (3.1.1): „Customers may enter a partner coupon. Our server
  checks it and shows an App Store offer code, which the customer redeems in Apple's own offer-code sheet
  (presentCodeRedemptionSheet). Price, payment and confirmation are Apple's. No hidden or cheaper in-app
  products are sold on iOS.“ plus a test coupon for the reviewer (created in production Ops, limit 5).
- [ ] **Step 2:** Owner checklist in `docs/handover.md`: create tier 50 offers in App Store Connect
  („Coupon 50 Annual“ 9,99 € pay up front 1 year, „Coupon 50 Lifetime“ 14,99 €), Play offer `coupon-50` with
  tags `rc-ignore-offer` + `ps-coupon-50` **before activation**, product `parkshield_lifetime_c50`, RevenueCat
  import; then enable the tier in Ops. Tier 75 stays off.
- [ ] **Step 3:** Deploy order: API (migration) to the test server → `promo.store_enabled` on there → license
  tester and TestFlight runs of `docs/test-guide.md` cases → production deploy with the switch off → 1.3.0
  builds (`production` profile) → review → release → switch on in production → one real iOS purchase with the
  tier code, refunded afterwards (design §14 open check).
- [ ] **Step 4: Run** `npm run format:check` — PASS. **Commit** — `docs: store coupons release plan`.
