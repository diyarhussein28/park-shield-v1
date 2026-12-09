# Store coupons (App First) — investigation and proposed architecture

_Status: **draft, waiting for the owner's choice of approach** (2026-12-09). Nothing is built._
_Input: owner PDF „Coupon & Promotion Management“ (December 2026) and the owner's brief of 2026-12-09:
keep App First, no Stripe checkout on the website, Ops is the only management interface, purchases stay in
the App Store / Google Play through RevenueCat._

## 1. Intent

More paying customers through influencers, partners and campaigns, and a measurable result per campaign
(redemptions, revenue, commission). Separate from complimentary access (free, by e-mail,
`docs/complimentary-access.md`). Not a price cut for everyone.

Goals: one ParkShield coupon (e.g. `ALEX25`) managed in Ops, entered in the app (onboarding paywall or
„Abo“ screen), validated by our server, valid for Annual, Lifetime or both, on iOS and Android; redemption
counted only from verified store transactions (RevenueCat webhook → REST subscriber → `store-sync`).

Non-goals (this round): website checkout; „discount on all renewals“ (PDF option, not possible with native
store offers, see §4.6); 100 % giveaways (use complimentary access); affiliate payouts (PDF phase 3).

Anti-goals: an App Review rejection that blocks app updates; any existing customer paying a different
price or losing the entitlement; a coupon that is counted but never paid.

## 2. What exists today (code review 2026-12-09)

| Area | State |
| --- | --- |
| `promo_codes` (schema v3) | `code citext UNIQUE`, `kind` (`percent_off`, `amount_off`, `extra_months`), `value`, `stripe_coupon_id`, `partner_id`, `applies_to plan_code[]` (only `standard` left), `price_lock_months`, `max_redemptions`, `valid_until`, `is_active`, `created_by`. |
| `promo_redemptions` | `(promo_code_id, subscription_id, redeemed_at)`, written only by the Stripe webhook path. |
| `partners` | name, contact, `commission_pct`, active. Ops page `/partner`. |
| `apps/api/src/ops/promo.service.ts` | list (with redemption count), create (Stripe coupon `duration: once`), deactivate (deletes the Stripe coupon); audit `promo.create` / `promo.deactivate`; permission `promo.manage` (finance, admin). |
| Ops `/gutscheine` | list + create + deactivate for the above. |
| `billing.service.ts` checkout | `promoCode` only on the **Stripe** path, yearly only (`lifetime && promoCode` → `promo_invalid`). |
| App `components/subscription.tsx` | promo field shown only when `!store` (Stripe fallback in test builds). **Store purchases have no coupon at all today.** |
| App `lib/purchases.ts` | `react-native-purchases` **11.0.4** (Expo SDK 58), offering `default`: `$rc_annual` → `parkshield_yearly` (Play: `parkshield_yearly:yearly`), `$rc_lifetime` → `parkshield_lifetime`; entitlement `parkshield_pro`; `purchasePackage` only. |
| `store-sync.service.ts` | webhook stores the event id once, worker reads the v1 subscriber (truth), one `subscriptions` row per store contract, `store_product_id`, `store_price_cents` (RevenueCat price), refunds via `refunded_at` / `CANCELLATION`+`CUSTOMER_SUPPORT`. The `offer_code` webhook field is not read yet. |
| Prices | `PLAN_PRICE_CENTS` / `STORE_PLAN_PRICE_CENTS` 1999, `LIFETIME_PRICE_CENTS` / `STORE_LIFETIME_PRICE_CENTS` 2999 (the PDF's 49,99 € is wrong). |

## 3. Platform facts (checked 2026-12-09)

**Apple**
- Offer codes now cover **all IAP types incl. non-consumables** (Apple news 2025-10-29; WWDC25 „What's new
  in App Store Connect“). For a non-consumable: paid (discounted price) or free offer; eligibility „never
  purchased“ / „purchased in the last 30 days“ / „more than 30 days ago“; up to 10 active IAP offers per app;
  custom codes up to 64 characters without special characters, redemption limit per batch up to 25,000,
  optional expiry up to 6 months; one code per offer per Apple ID; 1 million codes per app per quarter;
  redemption in-app from iOS 16.3. In-app purchase *promo codes* can no longer be created from 2026-03-26.
- Subscription offer codes: pay as you go / pay up front / free; eligibility new, existing, expired
  subscribers; renews at the standard price after the offer; up to 10 active offers per subscription.
- **App Store Connect API** has create/read/update endpoints for custom codes of both:
  `subscriptionOfferCodeCustomCodes` and `inAppPurchaseOfferCodeCustomCodes` (+ the offer endpoints). So Ops
  can create and deactivate the Apple codes itself.
- Promotional offers (server-signed, JWS since WWDC25) target **existing and lapsed** subscribers, not new
  ones → not usable for acquisition coupons.
- Introductory offers: one per subscription group per Apple ID; for a 1-year subscription pay-up-front and
  pay-as-you-go 1 year are allowed.
- **Guideline 3.1.1 risk:** apps „may not use their own mechanisms to unlock content or functionality“.
  Developer-forum reports show rejections for an own code field that switches to a hidden, cheaper IAP
  product (forum threads 127225, 802352: „uses promo codes to unlock discounts“). No official Apple statement
  allows it. Apple's own offer codes are the sanctioned route.

**Google Play**
- Subscription offers with **developer-determined eligibility** on a base plan: the app chooses the offer
  token; e.g. one discounted phase of 1 year, then the base plan price. Low policy risk (Play Billing is used,
  the app decides who sees which offer, which is exactly what the feature is for).
- One-time-product discount offers exist since Play Billing Library 8 (2025), but **RevenueCat does not
  support them yet** (RevenueCat staff, community 2025); RevenueCat's own workaround is a second, discounted
  one-time product attached to the same entitlement.
- Play promo codes give a free trial (subscriptions) or the item for free (one-time products), no
  percentage discount → not usable for 25/50/75 %.

**RevenueCat**
- Google offers: the SDK auto-selects the „best“ offer unless the offer carries the tag `rc-ignore-offer`;
  the app can buy a specific `SubscriptionOption` (`purchaseSubscriptionOption`).
- Webhook events carry `offer_code` (Apple offer codes) and `price` / `price_in_purchased_currency`;
  `presented_offering_id` too. To verify in sandbox: `offer_code` for Play offers and whether it repeats on
  renewals.
- `presentCodeRedemptionSheet()` opens Apple's redemption sheet (no prefill). The redemption URL
  `https://apps.apple.com/redeem?ctx=offercodes&id=<appId>&code=<code>` opens it with the code filled in
  (leaves the app for the App Store, returns afterwards).

## 4. Approaches

### 4.1 Per platform and plan

| | Annual (first year discounted, then 19,99 €) | Lifetime (29,99 €) |
| --- | --- | --- |
| **iOS** | A: Apple subscription offer code (offer per tier, custom code per coupon, created by Ops through the ASC API) · B: hidden subscription products with an introductory offer · C: promotional offer (ruled out: not for new customers) | A: Apple IAP offer code (paid offer per tier) · B: hidden discounted non-consumables |
| **Android** | Developer-determined offer per tier on `parkshield_yearly:yearly` (`rc-ignore-offer`) | Discounted one-time products per tier (Play one-time offers not in RevenueCat yet) |

iOS B (own code → hidden cheaper product) is the cheapest to build but is exactly the pattern reported as
rejected under 3.1.1. **Recommendation: iOS A, Android as in the table.** Discounted products only where the
store gives us no native offer we can use (Android lifetime).

### 4.2 Three ways to put it together (the owner's choice)

1. **Recommended — one ParkShield coupon, native redemption per platform.** The customer types `ALEX25` in
   our field; the server validates and reserves; Android buys the tier offer / tier product directly in the
   Play sheet; iOS opens Apple's redemption page with the matching Apple code prefilled (the customer
   confirms with Face ID, Apple applies the price). Everything is managed in Ops; Apple codes are created and
   deactivated through the ASC API.
   - Trade-off: on iOS the customer leaves the app for a moment; Apple codes exist outside our control too
     (anyone who knows the Apple code can redeem it in the App Store; Apple still enforces its own
     eligibility and limit).
   - Residual review risk: an own code field that leads to Apple's offer code. Lower than hidden products,
     not zero. Mitigation: ask App Review before release (App Review contact / „Meet with Apple“), keep
     approach 2 ready as fallback.
2. **Apple-only redemption on iOS.** No own field on iOS: a button „Code einlösen“ opens Apple's sheet; the
   customer types the Apple code. The Apple code equals the ParkShield code for one plan (`ALEX25`) and a
   suffix for the other (`ALEX25L`), because one Apple custom code belongs to one offer only. Android as in 1.
   - Trade-off: lowest review risk; but no server check before purchase on iOS (new-customer and
     one-per-customer rules come from Apple only), and a coupon „for both plans“ means two codes on iOS.
3. **Hidden discounted products everywhere** (Apple and Google). Simplest code, fully server-controlled.
   - Trade-off: documented 3.1.1 rejections on iOS; Apple subscription products in the same group appear in
     the customer's subscription settings. Not recommended.

## 5. One coupon for Annual and Lifetime on both platforms (approach 1)

Ops creates `ALEX25`, tier 25 %, plans = both. The server stores one `promo_codes` row and, for iOS, two
Apple custom codes (internal, e.g. `PSY` + random / `PSL` + random) under the global tier offers
„Coupon 25 Annual“ (`parkshield_yearly`) and „Coupon 25 Lifetime“ (`parkshield_lifetime`). Android needs
nothing per coupon: tier offers and tier products exist once.

```
App field „Gutscheincode“ ── POST /v1/billing/promo/check {code, term, platform}
        server: rules → reservation (30 min) → answer
   Android: { optionId: "coupon-25" }      → purchaseSubscriptionOption (annual)
            { productId: "parkshield_lifetime_c25" } → purchaseStoreProduct (lifetime)
   iOS:     { redeemUrl: ".../redeem?ctx=offercodes&id=…&code=PSY…" } → Apple redemption page
        RevenueCat webhook → store.sync (unchanged truth) → match → promo_redemptions row
```

Matching a store purchase to a coupon, in order: Apple `offer_code` → Apple code row; Android lifetime
product id → tier; Android annual offer (webhook field if present, else: open reservation of this user + term
+ paid price below the standard price). A discounted purchase without any match is recorded as
„unattributed discount“ for Ops, never rejected (a paid store purchase cannot be refused afterwards).

## 6. Limits and edge cases

- **Eligibility:** „new customers only“ = no earlier `subscriptions` row of any provider (incl. complimentary
  and Stripe) — checked by us; Apple additionally applies its own rule (offer eligibility), Google only ours.
  On iOS (approach 2) only Apple's rule.
- **Expiry:** checked at `check`; Apple codes get the same expiry (max 6 months or no end date; longer
  coupons need a renewed batch, done by Ops automatically or a warning). A reservation expiring between check
  and purchase still counts the paid purchase.
- **Redemption limit:** reservations count against `max_redemptions` atomically (row lock on the promo).
  Overshoot is possible when a reservation expired and the purchase still completes → counted, shown in Ops.
  Apple code limit = our limit (second guard).
- **One per customer:** unique `(promo_code_id, user_id)` for live reservations and redemptions; Apple adds
  one per Apple ID per offer (so one Apple ID can use only one coupon of the same tier offer, ever).
- **Refunds:** `store-sync` already marks `refunded_at`; the redemption gets `refunded_at`, revenue and
  commission drop out; the slot is **not** given back by default (owner decision).
- **Renewals:** first year only. Renewal at 19,99 € comes from the store; `store_price_cents` follows
  RevenueCat's price. Store sandbox: 1 year = 1 hour (Apple), 30 min (Google) for the test.
- **Concurrent purchases:** existing per-user advisory lock in `sync` and the „never two live contracts“
  rule stay; reservations use `SELECT … FOR UPDATE` on the promo row.
- **Prices:** 25 / 50 / 75 % of 19,99 € = 14,99 / 9,99 / 4,99 €; of 29,99 € = 22,49 / 14,99 / 7,49 € —
  nearest store price points to confirm. 75 % annual (4,99 € gross, about 3,57 € net after VAT and the 15 %
  store fee) is below the sticker cost (`prices.sticker_value_cents` 3 €) plus postage: owner to confirm.
- **Legal:** the paywall and the contract confirmation must show the first-year price and the renewal price
  (PAngV, §312j BGB); lawyer note in `LEGAL_REVIEW.md`.

## 7. Store and RevenueCat configuration (once)

**App Store Connect**
1. `parkshield_yearly`: three offer-code offers „Coupon 25/50/75 Annual“, pay up front (or pay as you go)
   1 year at 14,99 / 9,99 / 4,99 €, Germany, eligibility **new subscribers** (owner: also expired?).
2. `parkshield_lifetime`: three IAP offers „Coupon 25/50/75 Lifetime“, paid offer 22,49 / 14,99 / 7,49 €,
   eligibility **never purchased**.
3. App Store Connect API key (role App Manager) → server env `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY`,
   `ASC_APP_ID` (never in git). Sandbox offer codes for testing.

**Google Play Console**
1. `parkshield_yearly` → base plan `yearly`: offers `coupon-25`, `coupon-50`, `coupon-75`, eligibility
   **Developer determined**, one phase „single payment, 1 year“ at the tier price, tags `rc-ignore-offer`.
2. One-time products `parkshield_lifetime_c25`, `_c50`, `_c75` (22,49 / 14,99 / 7,49 €, Germany only).

**RevenueCat**
1. Import the three Android lifetime products, attach them to entitlement `parkshield_pro`.
2. Offerings `coupon_25/50/75` (Android lifetime package = tier product); `default` unchanged.
3. Webhook unchanged; verify `offer_code` arrives for Apple codes and what Play offers send.

## 8. Database (additive migration, existing rows untouched)

- `promo_codes` + `channel` (`stripe` legacy | `store`), `tier_pct smallint CHECK (tier_pct IN (25,50,75))`,
  `terms text[]` (`year`, `lifetime`), `valid_from timestamptz`, `one_per_customer bool default true`,
  `new_customers_only bool default true`, `campaign text`, `deactivated_at`, `updated_at`.
- `promo_store_codes` (promo id, platform, term, store offer id, store code id, the Apple code stored hashed + encrypted like decal
  codes (hard rule 1), status, expires_at).
- `promo_reservations` (id, promo id, user id, term, platform, status reserved/purchased/expired, expires_at,
  created_at; unique live `(promo_id, user_id)`).
- `promo_redemptions` + `user_id`, `term`, `provider`, `amount_cents`, `commission_cents`, `refunded_at`,
  `match` (`offer_code` | `product` | `reservation` | `unattributed`).
- `app_settings`: `promo.store_offers` (tier → Apple offer ids, Play offer ids, Play lifetime product ids),
  `promo.reservation_minutes` (30), `promo.enabled` (kill switch, default off).

## 9. Backend

- `PromoService` (ops): create store coupon (random code from `randomCrockford`, or custom, normalised to
  `A–Z0–9`), deactivate (also the Apple codes via ASC API, through the outbox for retries), edit dates/limit,
  stats (redemptions, revenue, commission from `partners.commission_pct`, plan split), CSV export; every
  action audited (`promo.*`).
- New `providers/app-store-connect.ts` (JWT ES256, fake adapter for tests).
- `POST /v1/billing/promo/check` (session, rate-limited, registered in `security/routes.test.ts`): rules →
  reservation → platform answer. Error codes: `promo_invalid`, `promo_expired`, `promo_not_yet_valid`,
  `promo_inactive`, `promo_exhausted`, `promo_plan`, `promo_used`, `promo_not_new_customer`.
- `store-sync`: read `offer_code` and `presented_offering_id` into the hint; after the subscription
  insert/update, `PromoRedemptions.match()` inside the same transaction; refunds set `refunded_at`. Existing
  logic unchanged for purchases without a coupon.
- Stripe promo path stays as it is (test builds only).

## 10. UI

- App paywall `/tarif` and the plan screen: „Gutscheincode?“ (collapsed), „Einlösen“ → shows „25 % Rabatt:
  erstes Jahr 14,99 €, danach 19,99 € / Jahr“ and „Lifetime 22,49 € statt 29,99 €“, „Entfernen“; Android
  buttons buy directly; iOS button „Mit Apple einlösen“ (calls `prepare` first for the consents, then opens
  the redemption URL). Texts in `packages/i18n` (de first). Needs a new store build (new native call
  `purchaseSubscriptionOption` is in the SDK already; no native module change expected → EAS Update may be
  enough, to verify).
- Ops `/gutscheine`: list with search/filter (active, expired, partner, campaign), detail page with stats
  and CSV, create form (random/custom, tier, plans, from/to, limit, one per customer, new customers only,
  partner/campaign), activate/deactivate, Apple code sync state.

## 11. Testing

- Unit: rule evaluation, price table, matching (pure functions).
- API integration (harness, FakeStore extended with `offerCode`, product and price; fake ASC): check →
  reservation → webhook → redemption; duplicate webhooks; two concurrent checks at `max-1`; expiry between
  check and purchase; refund; renewal at full price; purchase without coupon unchanged; existing
  subscriptions untouched (snapshot of all rows before/after the migration in `db:check`).
- E2E (Playwright, ops): create, deactivate, audit entries, CSV.
- App (Jest): field states and errors.
- Sandbox on the test server: Apple sandbox offer codes (annual + lifetime) on TestFlight, Google license
  testers with the developer-determined offer and the tier product, RevenueCat sandbox events; then one real
  purchase each with a 25 % coupon and a refund, before production.

## 12. Open decisions (owner)

1. Approach 1, 2 or 3 (§4.2).
2. Tiers 25 / 50 / 75 % — also 75 % on the annual plan (margin, §6)?
3. „New customers“: never had any ParkShield contract, or also lapsed customers welcome back?
4. Refunded redemptions: give the slot back or not (proposal: not)?
5. Commission base: gross price, net of VAT, or net of VAT and store fee (proposal: net of VAT and fee)?
6. Campaign links (`?promo=`) without tracking: count clicks anonymously only; attribution comes from the
   code the customer types (no deferred deep linking, privacy rules) — acceptable?
