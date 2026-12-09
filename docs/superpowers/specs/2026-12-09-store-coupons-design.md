# Store coupons (App First) — design

_Status: **approach 1 approved by the owner on 2026-12-09; PoC P1–P4 done the same day; report and go recommendation in §14.**
No production code is built yet._
_Input: owner PDF „Coupon & Promotion Management“ (December 2026) and the owner's briefs of 2026-12-09._

## 1. Intent and owner decisions

More paying customers through influencers, partners and campaigns, and a measurable result per campaign
(redemptions, revenue, commission). Separate from complimentary access (free, by e-mail,
`docs/complimentary-access.md`).

Owner decisions (2026-12-09, binding):

- **App First stays.** No Stripe checkout on the website; purchases only in the App Store / Google Play
  through RevenueCat. Ops is the only place where coupons and campaigns are managed.
- Keep `parkshield_yearly`, `parkshield_lifetime` and the entitlement `parkshield_pro`. Reuse and extend
  `promo_codes`, `promo.service.ts`, `/gutscheine` and the partners.
- iOS: **native Apple offer codes**, no hidden discounted products. Android Annual: **developer-determined
  subscription offers**. Android Lifetime: **predefined discounted one-time products** (our SDK cannot buy
  Play one-time offers, §3).
- **Tiers:** Annual 25 % and 50 % (first year only, then the standard price); Annual 75 % exists but is
  **off by default**; Lifetime 25 %, 50 %, 75 %. Every tier can be switched on and off in Ops.
- **Coupon features:** random or custom code; start and end date; **maximum redemptions, always set** (owner
  decision 2026-12-09: no unlimited coupons; Apple quota 1,000,000 codes per quarter (corrected 2026-12-09, was 10,000, §6)); one redemption per customer by default; optional new-customers-only; Annual, Lifetime or
  both; influencer/partner; campaign links and attribution; revenue and commission; activate/deactivate;
  audit log.
- **New customer** = has never completed a paid ParkShield purchase, however old the account is. The
  store's own eligibility applies on top.
- **Customer experience:** coupon field in onboarding (paywall) and on the plan screen; server-side
  validation; real localized store prices after validation; remove or replace before buying; the Annual
  renewal price shown clearly; the store's own purchase confirmation; clear errors.
- **Automation:** after the one-time store and RevenueCat set-up, a new coupon or campaign needs no app build
  and no manual store work.
- **Integrity:** atomic reservations and limits; abandoned, pending, cancelled and interrupted purchases
  handled; redemptions only from verified store transactions and RevenueCat events; idempotent webhooks;
  refunds and revocations; no duplicate commission; never an entitlement from the client alone; staging and
  production isolated; **a coupon tracking failure never touches a legitimate store purchase.**

Non-goals: website checkout; „discount on all renewals“ (not possible with native store offers); 100 %
giveaways (complimentary access does that); affiliate payouts (PDF phase 3 — we track commission, we do not
pay it).

Anti-goals: an App Review rejection that blocks app updates; an existing customer paying a different price or
losing the entitlement; a coupon counted but never paid.

## 2. What exists today (code review 2026-12-09)

| Area | State |
| --- | --- |
| `promo_codes` (schema v3) | `code citext UNIQUE`, `kind` (`percent_off`, `amount_off`, `extra_months`), `value`, `stripe_coupon_id`, `partner_id`, `applies_to plan_code[]`, `price_lock_months`, `max_redemptions`, `valid_until`, `is_active`, `created_by`. |
| `promo_redemptions` | `(promo_code_id, subscription_id, redeemed_at)`, written only by the Stripe webhook path. |
| `partners` | name, contact, `commission_pct`, active. Ops page `/partner`. |
| `ops/promo.service.ts` | list, create (Stripe coupon `duration: once`), deactivate; audit `promo.create` / `promo.deactivate`; permission `promo.manage` (finance, admin). |
| Ops `/gutscheine` | list, create, deactivate. |
| `billing.service.ts` | `promoCode` only on the Stripe checkout (yearly only). |
| App `components/subscription.tsx` | promo field only when `!store` (Stripe fallback of test builds). **Store purchases have no coupon today.** |
| App `lib/purchases.ts` | `react-native-purchases` **11.0.4** (hybrid common 20.10.0), offering `default`: `$rc_annual` → `parkshield_yearly` (Play `parkshield_yearly:yearly`), `$rc_lifetime` → `parkshield_lifetime`; `purchasePackage` only. |
| `billing/store-sync.service.ts` | webhook event id stored once, worker reads the v1 subscriber (truth), one `subscriptions` row per store contract with `store_product_id` and `store_price_cents`; refunds via `refunded_at`. `offer_code` not read yet. |
| RevenueCat webhooks | test server **Sandbox only**, production **Production only** (handover §41) — already isolated. |
| Prices | 19,99 € / year, 29,99 € Lifetime (`packages/shared/src/plans.ts`). |

SDK 11.0.4 has what we need (checked in `node_modules`): `purchaseSubscriptionOption`, `SubscriptionOption`
with `id`, `tags`, `fullPricePhase`, `introPhase`; `purchaseStoreProduct`, `getProducts`;
`presentCodeRedemptionSheet`. No API for Play one-time-product offers.

## 3. Platform facts (checked 2026-12-09)

**Apple**
- Offer codes cover **all IAP types incl. non-consumables** (Apple news 2025-10-29). Non-consumable: paid
  (discounted) or free offer; eligibility `NON_SPENDER` / `ACTIVE_SPENDER` / `CHURNED_SPENDER`; up to 10
  active IAP offers per app. Subscriptions: `PAY_AS_YOU_GO` / `PAY_UP_FRONT` / `FREE_TRIAL`, eligibility
  `NEW` / `EXISTING` / `EXPIRED`, durations up to `ONE_YEAR`, renews at the standard price; up to 10 active
  offers per subscription. One code per offer per Apple ID. Quota: App Store Connect shows **1,000,000 codes per
  quarter** for this app (corrected 2026-12-09: the 10,000 seen in the PoC was only the sandbox-code quota; sandbox codes count against it; PoC, §14).
- **Custom codes:** up to 64 characters, no special characters; a batch has `numberOfCodes` (redemption
  limit, only 500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 20000 or 25000) and an optional `expirationDate` (up to 6 months, or no end); one custom code string
  belongs to one offer only; deactivation is immediate.
- **App Store Connect API:** `POST /v1/subscriptionOfferCodeCustomCodes` and
  `POST /v1/inAppPurchaseOfferCodeCustomCodes` (`customCode`, `numberOfCodes`, `expirationDate`, relationship
  `offerCode`); `PATCH …/{id}` with `active: false`. The API reports **no redemption counts** and has **no
  sandbox flag**; sandbox codes are made in App Store Connect and work in TestFlight (PoC, §14).
- Promotional offers are for existing and lapsed subscribers only → not for acquisition.
- **Guideline 3.1.1:** forum reports show rejections for own codes that unlock cheaper hidden products; our
  flow sends the customer to Apple's own offer-code redemption instead. Not confirmed by Apple → §13 P0.

**Google Play**
- Subscription offers with **developer-determined eligibility**: the app picks the offer; one phase of 1 year
  at a fixed or percentage price, then the base plan.
- One-time-product discount offers exist (Play Billing Library 8), but **RevenueCat does not support them**;
  RevenueCat's documented workaround is a discounted one-time product on the same entitlement.
- **Danger:** RevenueCat's SDK picks the „best“ offer of a base plan automatically. Every coupon offer must
  carry the tag **`rc-ignore-offer` before it is activated**, or every customer of the live app 1.2.0 would
  get the discount.

**RevenueCat**: webhook events carry `offer_code`, `price`, `price_in_purchased_currency`,
`presented_offering_id`, `product_id`, `environment`. PoC (§14): `offer_code` is the **offer** id (Play
`coupon-25`) or the Apple offer's **reference name** („Coupon 25 Annual“), never our coupon code; `price` is
USD.

## 4. Chosen approach (1) and the alternatives

| | Annual (first year discounted, then 19,99 €) | Lifetime (29,99 €) |
| --- | --- | --- |
| **iOS** | Apple subscription offer code: one offer per tier, **one custom code per tier** shared by all coupons of that tier (ASC API, rotated) | Apple IAP offer code: one offer per tier, **one custom code per tier** (ASC API, rotated) |
| **Android** | Developer-determined offer per tier on `parkshield_yearly:yearly`, tag `rc-ignore-offer` | One-time product per tier `parkshield_lifetime_c25/_c50/_c75` on `parkshield_pro` |

Rejected: Apple-only redemption without our field (no server check before purchase on iOS); hidden
discounted products everywhere (3.1.1 risk, owner: never on iOS).

## 5. One coupon for both plans on both platforms

Ops creates `ALEX25` (tier 25 %, plans both). The server stores one `promo_codes` row; nothing is created in
the stores per coupon. **One Apple custom code per tier and term** (owner decision 2026-12-09, §14 finding 2),
with an internal random name (e.g. `PSA7K3Q9X2M4` for Annual 25 %, `PSL…` for Lifetime 25 %), is kept by the
server through the ASC API and shared by every coupon of that tier. Android needs nothing per coupon. The
customer types `ALEX25`; the Apple code is handed out only after our check passed.

```
App: „Gutscheincode“  ALEX25 ──► POST /v1/billing/promo/check {code, platform}
   server: rules → reservation per plan → answer per enabled plan
     android annual:   { optionTag: "ps-coupon-25" }      → purchaseSubscriptionOption
     android lifetime: { productId: "parkshield_lifetime_c25" } → purchaseStoreProduct
     ios annual/lifetime: { appleCode: "PSA…" }  → copy + Apple's in-app sheet (owner decision, §11)
   app: shows the store's localized prices (Android: option/product price; iOS: discounted price
        from the server's tier table, final price shown by Apple's sheet)
RevenueCat webhook ─► store.sync (unchanged) ─► outbox promo.match ─► promo_redemptions
```

Matching a purchase to a coupon (revised after the PoC, §14 finding 1): the event's offer (`offer_code`) or
discounted product id gives the **tier**; the coupon comes from the newest live or recently expired
**reservation** of this user for that term, platform and tier. Only `INITIAL_PURCHASE` and
`NON_RENEWING_PURCHASE` events are matched (never `TRANSFER` or renewals). A discounted purchase without a
reservation is stored as `unattributed` (no commission) and shown in Ops. **Matching runs after the
subscription is committed, in its own outbox job: a coupon error can never block or undo a purchase.**

## 6. Rules, limits and edge cases

- **New customer** (server): no `subscriptions` row of `stripe`, `app_store` or `play_store` that was ever
  paid (`original_purchase_at` set or an invoice paid). Complimentary access does not count. My call: a
  refunded or withdrawn purchase still counts as completed (otherwise refund-and-rebuy repeats the discount).
  The 3 € sticker order does not count (it is not a plan). Store rules on top: Apple offers use `NEW` +
  `EXPIRED` (Annual) and `NON_SPENDER` + `CHURNED_SPENDER` (Lifetime) so coupons without the new-customer
  restriction still work for lapsed customers; our server narrows it. Google: our server only.
- **One per customer** (server): unique live reservation and unique redemption per `(promo, user)`. Apple
  adds: one redemption per Apple ID per offer — an Apple ID that used any 25 % Annual coupon cannot use
  another 25 % Annual coupon.
- **Limits:** `max_redemptions` counts redemptions + live reservations, checked under a row lock on the
  promo. Every coupon has a limit (owner decision 2026-12-09, no „unlimited“); **our server is the only
  per-coupon limit.** Each tier code is a batch of `promo.apple_batch_size` (1000; Apple allows only 500,
  1000, 1500, …, 25000); when its iOS redemptions reach `promo.apple_topup_ratio` (80 %) the worker adds a
  new batch (a new code string; the old one stays valid until used up or expired) while the quarter's
  remaining quota (`promo.apple_quota_per_quarter`, 1,000,000 (corrected 2026-12-09, was 10,000), sandbox codes included) allows it. When the quota
  is used up, iOS answers `promo_unavailable` until the next quarter and Ops shows it.
- **Dates:** checked at `check` and again at `match` (for the record only, never to refuse). Tier codes
  expire after at most 6 months (Apple) and are rotated before that; a coupon's dates are our server's only.
- **Leaked tier code:** a shared Apple code passed on outside our app skips our rules (new customer, one per
  customer, the coupon's limit); Apple still allows one redemption per Apple Account per offer. Such purchases
  have no reservation → `unattributed`. Ops alerts when `unattributed` iOS purchases of a tier exceed a
  threshold (`promo.leak_alert_count`, 10 per day) and offers „Code ersetzen“: deactivate the tier code at
  once and create a new one (customers in the middle of a purchase retry with the new code).
- **Reservations:** 30 minutes (`promo.reservation_minutes`). Cancel in the store sheet → the app releases
  it (best effort), else it expires. **Pending** payments (Play pending, Ask to Buy) and **interrupted**
  purchases (app closed after payment) arrive later through the webhook or „Käufe wiederherstellen“ and are
  matched even when the reservation has expired (the limit may then be exceeded by a few; Ops shows it).
- **Refunds / revocations:** `store-sync` already sets `refunded_at`; the redemption gets `refunded_at`,
  revenue and commission are reversed. The slot is **not** given back and the customer stays „used“ (my
  call, see §12).
- **Commission:** one per redemption (unique on `subscription_id`), on the **proceeds** (price − VAT − store
  fee) of the first payment only, never on renewals; reversed on refund. Payout is not part of this work.
- **Renewal:** first year only; the store renews at 19,99 €; `store_price_cents` follows RevenueCat.
- **Abuse on Android:** a modified client could buy `parkshield_lifetime_c75` without a coupon. It cannot be
  prevented (it is a paid store purchase); it is detected (`unattributed`) and shown in Ops.
- **Legal:** first-year price and renewal price shown before purchase and in the contract confirmation
  (PAngV, §312j BGB); lawyer note in `LEGAL_REVIEW.md` before release.

## 7. Margins (estimate, owner to confirm the costs)

Assumptions: 19 % VAT; store fee 15 % of the net price (Small Business Program — enrolment to confirm);
sticker incl. packaging and postage 2,60 € (`docs/05-business.md`, upper end; NFC stock sticker may cost
more); example commission 20 % of proceeds; running costs (server, push, at most one SMS per alert) not
included — they matter most for Lifetime, which is paid once.

| Plan / tier | Price | Net of VAT | Proceeds (−15 %) | − sticker | − 20 % commission |
| --- | --- | --- | --- | --- | --- |
| Annual, no coupon | 19,99 € | 16,80 € | 14,28 € | 11,68 € | — |
| Annual 25 % | 14,99 € | 12,60 € | 10,71 € | 8,11 € | 5,97 € |
| Annual 50 % | 9,99 € | 8,39 € | 7,14 € | 4,54 € | 3,11 € |
| Annual 75 % (off) | 4,99 € | 4,19 € | 3,56 € | 0,96 € | 0,25 € |
| Lifetime, no coupon | 29,99 € | 25,20 € | 21,42 € | 18,82 € | — |
| Lifetime 25 % | 22,49 € | 18,90 € | 16,06 € | 13,46 € | 10,25 € |
| Lifetime 50 % | 14,99 € | 12,60 € | 10,71 € | 8,11 € | 5,97 € |
| Lifetime 75 % | 7,49 € | 6,29 € | 5,35 € | 2,75 € | 1,68 € |

Annual coupons recover from the second year (19,99 € renewal). **Lifetime 75 % leaves about 1,70–2,75 € for
lifelong service** — recommended to keep it off by default like Annual 75 %, and to use it only for small,
limited campaigns. Prices are targets; the exact store price points are checked in the PoC.

## 8. Store and RevenueCat configuration (once)

**App Store Connect** (offers cannot be edited after creation — prices must be final)
1. `parkshield_yearly` → offer codes: „Coupon 25 Annual“, „Coupon 50 Annual“, „Coupon 75 Annual“;
   `PAY_UP_FRONT` `ONE_YEAR` (fallback `PAY_AS_YOU_GO` 1 × `ONE_YEAR` if pay-up-front is not offered),
   14,99 / 9,99 / 4,99 €, Germany, eligibility `NEW` + `EXPIRED`, auto-renew on.
2. `parkshield_lifetime` → IAP offer codes „Coupon 25/50/75 Lifetime“, 22,49 / 14,99 / 7,49 €, eligibility
   `NON_SPENDER` + `CHURNED_SPENDER`.
3. API key (role App Manager, to confirm) → `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY`, `ASC_APP_ID`
   only in `server.env` of the server that may create codes (§10).

**Google Play Console**
1. `parkshield_yearly` → base plan `yearly` → offers `coupon-25`, `coupon-50`, `coupon-75`: eligibility
   **Developer determined**, one phase „single payment“ 1 year at the tier price, tags **`rc-ignore-offer`**
   and `ps-coupon-25` (etc.) — tags set **before** activation.
2. One-time products `parkshield_lifetime_c25`, `_c50`, `_c75`, Germany only. Play takes prices net of VAT and
   charms them to ,99: `_c25` = **21,99 €** (owner decision 2026-12-09; Apple stays 22,49 €), `_c50` 14,99 €,
   `_c75` 7,49 € → check the charmed price when creating it.

**RevenueCat**
1. Import the three Android lifetime products, attach them to `parkshield_pro`. Offering `default` unchanged.
2. Webhooks unchanged (Sandbox → test server, Production → production).

## 9. Database (additive migration; existing rows untouched)

- `promo_codes` + `channel` (`stripe` legacy | `store`), `tier_pct smallint`, `terms text[]` (`year`,
  `lifetime`), `valid_from`, `one_per_customer bool default true`, `new_customers_only bool default false`,
  `campaign text`, `deactivated_at`, `updated_at`.
- `promo_tiers` (term, pct, enabled, Apple offer id, Play offer id + tag, Play product id, target price
  cents, updated_by/at) — the tier switches in Ops (hard rule 6: no hard-coded limits).
- `promo_store_codes` (tier, term, Apple custom code id, code encrypted + hash like decal codes,
  `number_of_codes`, `quarter`, `expires_at`, `active`, `replaced_at`, sync state) — per tier, not per coupon.
- `promo_reservations` (promo, user, term, platform, status `reserved` / `released` / `expired` /
  `purchased`, `expires_at`; unique live `(promo, user, term)`).
- `promo_redemptions` + `id`, `user_id`, `term`, `provider`, `amount_cents`, `proceeds_cents`,
  `commission_cents`, `refunded_at`, `match` (`offer_code` | `product` | `reservation` | `unattributed`);
  unique `subscription_id`.
- `promo_link_clicks` (promo, day, count) — anonymous, no IP, no cookie.
- `app_settings`: `promo.store_enabled` (kill switch, default off), `promo.reservation_minutes` (30),
  `promo.apple_quota_per_quarter` (1000000; corrected 2026-12-09, was 10000), `promo.apple_batch_size` (1000), `promo.apple_topup_ratio` (0.8),
  `promo.leak_alert_count` (10).

## 10. Backend

- **Ops** (`PromoService`, permission `promo.manage`, every action audited `promo.*`): create (random
  `randomCrockford` or custom, normalised to `A–Z0–9`, unique), edit dates/limit/partner/campaign,
  activate/deactivate, tier switches, stats (redemptions, revenue, proceeds, commission, plan split,
  link clicks), CSV export. Apple tier codes are created, topped up, rotated and deactivated through the outbox
  (`promo.apple_sync`, retries, idempotent by our row id); „Code ersetzen“ per tier in the tier panel.
- **`providers/app-store-connect.ts`**: JWT ES256, custom code create/deactivate; fake adapter for tests
  and for every environment without the key.
- **`POST /v1/billing/promo/check`** (session, rate limit per user and IP, registered in
  `security/routes.test.ts`) and `DELETE /v1/billing/promo/reservation`. Errors: `promo_invalid`,
  `promo_expired`, `promo_not_yet_valid`, `promo_inactive`, `promo_exhausted`, `promo_plan`, `promo_used`,
  `promo_not_new_customer`, `promo_unavailable` (tier off / kill switch).
- **`store-sync`**: reads `offer_code`, `presented_offering_id`, `price` into the hint; after the commit it
  queues `promo.match` (idempotent per subscription). Purchases without a coupon behave exactly as today.
- **Campaign links:** `https://park-shield.de/g/<CODE>` — a public page (no checkout) with the code, a copy
  button, the store badges and „In der App unter ‚Gutscheincode‘ eingeben“; counts a click per day
  anonymously. With the app installed, the universal link `park-shield.de/app/gutschein/<CODE>` opens the
  plan screen with the code filled in. No deferred deep linking (privacy): attribution comes from the code.
- **Staging isolation:** RevenueCat already separates Sandbox and Production. The ASC API has no sandbox
  switch and both servers talk to the same App Store app: **only production gets the ASC key**; the test
  server uses the fake ASC adapter plus sandbox codes made by hand in App Store Connect (to confirm in the
  PoC). Google offers and products are shared by design; license testers buy in staging.

## 11. UI

- **App** (paywall `/tarif` in onboarding and the plan screen): „Gutscheincode?“ → field + „Prüfen“ →
  „ALEX25 · 25 % Rabatt“ with „Entfernen“ / replace; Annual „14,99 € im ersten Jahr, danach 19,99 € / Jahr“,
  Lifetime „22,49 € statt 29,99 €“ (Android: the store's localized price strings; iOS: the tier table,
  Apple's sheet shows the final price). Android: the normal buy buttons buy the offer/product. iOS (owner decision 2026-12-09:
  **Apple's in-app sheet**, not the redemption URL): „Mit Apple-Code kaufen“ → `prepare` (consents) → the app
  shows the Apple code (`PSA…`) large with „Kopiert“ (copied to the clipboard automatically) and one line
  „Im nächsten Fenster einfügen und bestätigen“ → `presentCodeRedemptionSheet()` (the sheet cannot be
  pre-filled) → the customer pastes and confirms in Apple's sheet → back in the app → sync. Cancel in the
  sheet → reservation released. Errors per code above. Texts in `packages/i18n` (de first). The PoC proved
  that a JS-only change reaches existing builds as an EAS Update; the first release still goes through App
  Review (§14).
- **Ops `/gutscheine`:** list with search and filters (active, expired, partner, campaign, tier), detail with
  stats, link, QR code of the campaign link and CSV; create/edit form; tier panel with on/off switches; Apple
  code sync state and errors.

## 12. Answers to the open questions (former §12)

1. Approach → 1 (owner).
2. Tiers → owner decision §1. My recommendation added: Lifetime 75 % **off by default** too (§7).
3. New customer → owner definition §1; refunded purchases still count as completed (my call, §6).
4. Refunds → slot not given back, revenue and commission reversed (my call).
5. Commission → on proceeds (net of VAT and store fee), first payment only, once per purchase (my call).
6. Campaign links → anonymous click count + typed code for attribution, no tracking (my call; privacy).

## 13. Proof of concept on the test server (before the full build)

Goal: prove the risky parts with the 25 % tier only, without touching existing customers.

- **P0 App Review (owner):** ask App Review before building (App Store Connect → Contact → App Review, or a
  „Meet with Apple“ consultation). Draft: „Our app has a field where customers enter a partner coupon. Our
  server checks the coupon and then opens Apple's offer-code redemption page with an App Store Connect
  custom offer code. The price, payment and confirmation are Apple's. Is this compliant with 3.1.1?“
- **P1 Store set-up (25 % only):** §8 for tier 25 (Apple Annual + Lifetime offer, Play offer with
  `rc-ignore-offer` and product `parkshield_lifetime_c25`, RevenueCat import); sandbox custom codes in App
  Store Connect; ASC API key.
- **P2 Code (test environments only):** log the RevenueCat event fields (`offer_code`, `product_id`,
  `price`, `presented_offering_id`, `environment`); a script that creates and deactivates one custom code
  through the ASC API; a hidden dev screen in `preview` builds that lists the Play subscription options,
  buys `coupon-25` and `parkshield_lifetime_c25`, and opens the Apple redemption URL.
- **P3 Run:** TestFlight sandbox (Annual + Lifetime via redemption URL, renewal at 19,99 € after the sandbox
  year), Play license tester (offer + product), RevenueCat sandbox events on the test server; existing
  `default` offering purchase unchanged; app 1.2.0 still shows 19,99 €.
- **P4 Report:** pay-up-front availability, price points, attribution per platform, sandbox code behaviour,
  EAS Update vs. build, App Review answer → go / no-go for the full build.

## 14. PoC report (P4, 2026-12-09) — go for the full build, with four changes

Runs: Play license tester on the owner's Galaxy S25 (internal testing 1.2.0 (15)), TestFlight 1.2.0 (12) on the
owner's iPhone, both against the test server with the hidden PoC screen; ASC API probe on production. Details
and raw events: `docs/handover.md` §75, §75a, §75b, §75c.

**Proven**

| Question (§13) | Answer |
| --- | --- |
| Existing customers unaffected? | **Yes.** The `default` offering still sells 19,99 € / 29,99 € on Android although `coupon-25` is active (`rc-ignore-offer` works); the Lifetime coupon products are in no offering; Apple offer codes need a code. |
| Android Annual offer | `purchaseSubscriptionOption(coupon-25)`: 14,99 € first year, then 19,99 €; entitlement `parkshield_pro`; server row `year`, 1499. |
| Android Lifetime product | `purchaseStoreProduct(parkshield_lifetime_c25)`: 21,99 €; server row `lifetime`, 2199. Play shows its own withdrawal-consent dialog first. |
| iOS Annual offer code | Apple's offer-code sheet in TestFlight accepts **sandbox codes**; 14,99 € pay up front for one year; webhook received. |
| Pay up front 1 year (Apple) | Exists for offer codes; no pay-as-you-go fallback needed. |
| Price points (tier 25) | Apple 14,99 € / 22,49 €; Play subscription 14,99 €; Play one-time **21,99 €** (charmed, owner decision). |
| ASC API automation | Works from production: list offers, create a custom code per offer (HTTP 201), deactivate (HTTP 200). |
| Staging isolation | RevenueCat Sandbox → test server, Production → production; ASC key on production only; Apple sandbox codes are made in App Store Connect (UI) and need no API. |
| Renewal after the discount (Play) | First sandbox renewal at **19,99 €** (`RENEWAL`, `offer_code` empty, `periodType: NORMAL`): the coupon ends after the first period as intended. |
| EAS Update vs. build | The PoC screen reached the 1.2.0 test builds as an EAS Update (all needed SDK calls are already in the binary). |

**Findings that change the design**

1. **The webhook names the offer, not the code.** Apple: `offer_code = "Coupon 25 Annual"` (the offer's
   reference name; the typed code is not sent, at least for one-time sandbox codes). Play: `offer_code =
   "coupon-25"`. Both identify the **tier only**. → The **reservation** (§5) becomes the primary match on both
   platforms: user + term + platform + tier offer + time window, accepting only `INITIAL_PURCHASE` /
   `NON_RENEWING_PURCHASE` (never `TRANSFER` or renewals). The event's offer/product only confirms the tier.
   Apple offers get stable machine names (`ps-coupon-25-annual`, `ps-coupon-25-lifetime`, …) because that
   string is what arrives. To check on the first production custom code: whether Apple then sends the custom
   code string instead (it would allow a direct match; the design must not depend on it).
2. **Apple codes per coupon are coarse.** `numberOfCodes` only accepts 500, 1000, 1500, 2000, 2500, 5000,
   7500, 10000, 15000, 20000, 25000 and the sandbox-code quota is 10,000 (corrected 2026-12-09: the production offer-code quota is **1,000,000 per quarter**). → The server's `max_redemptions` is the limit; the Apple batch is the next allowed size above it;
   Ops reserves that size against `promo.apple_quota_per_quarter` and refuses a coupon that does not fit.
   Consider one shared Apple custom code per tier and term (rotated each quarter) instead of one per coupon —
   attribution is by reservation anyway (finding 1), and it saves quota. **My recommendation: one Apple code
   per tier and term**, plus our server checks. **Owner decision 2026-12-09: per tier** (§5, §6, §9).
3. **A leaked Apple code bypasses our rules.** The code travels in the redemption URL, so a customer can pass it
   on; Apple then only enforces one redemption per Apple Account per offer and the batch size. Such purchases
   arrive without a reservation and are stored as `unattributed` (no commission). Accepted risk; shown in Ops.
4. **Prepare gate and upgrades.** `/v1/billing/store/prepare` refused (`already_subscribed`) a Lifetime coupon
   purchase while an Annual subscription was active. The real flow keeps the gate; an „Annual → Lifetime with
   coupon“ upgrade is out of scope unless the owner wants it.

**Other notes**: RevenueCat `price` is USD — revenue and commission use `price_in_purchased_currency` +
`currency`. `periodType` differs (Play `INTRO`, Apple `NORMAL`); not used. Play one-time prices are entered
net of VAT and charmed to ,99: `_c50` 14,99 € works, **`_c75` 7,49 € is impossible** (6,99 € or 7,99 €) —
decide when tier 75 is switched on.

**Not verified (and why)**

- **iOS Lifetime offer code:** the owner's Apple Account already owns `parkshield_lifetime` from earlier tests,
  so Apple refused it („already bought“, correct behaviour). Needs a tester Apple Account without that purchase.
- **Apple's redemption URL with a custom code** (the planned iOS flow): sandbox codes work only in the sheet,
  custom codes only in production. **Owner decision 2026-12-09: the iOS flow uses the in-app sheet**
  (`presentCodeRedemptionSheet`) with the code shown and copied — the path the PoC proved; the URL is not used.
  Still to check once in production: a real tier custom code in the sheet (real purchase, refunded after).
- **Renewal at 19,99 € on iOS:** the Apple sandbox renewal was not observed (the account's Lifetime wins).
- **App Review (3.1.1):** no answer possible before a build; the explanation goes into the review notes of the
  first build with the coupon field (owner decision).

**Go / no-go: go**, with the changes above. Proposed order: (1) owner decisions on finding 2 (one Apple code per
tier vs. per coupon) and the iOS flow (sheet vs. URL); (2) migration + Ops + `promo/check` + `promo.match`
behind `promo.store_enabled` (off); (3) app field; (4) tiers 50 % in the stores; (5) a reviewed store build
(1.3.0) with the review notes — although an EAS Update could deliver the field, a purchase-flow change goes
through App Review once; (6) switch on in production.
