# ParkShield — project status and team notes

The living status of the go-live: what is done, what is next, the decisions taken and the
test-only relaxations that must be undone before launch. It replaces notes that used to live only
on one laptop, so **everyone (and every AI agent) on every machine reads the same state**.

**Keep it current.** Whoever finishes a step updates this file in the same commit and pushes to
`main`. Dates are absolute (YYYY-MM-DD).

> The repository is **public**. Never write secrets, keys, passwords, customer data, phone numbers
> or e-mail addresses of real customers here. Names of env vars are fine; their values are not.

_Last updated: 2027-01-02 (**release 1.8.0 started** (monthly plan and 7-day trial, lawyer's approval reported by the owner): `park-shield.de` runs **`v1.0.23`** (= `1471764`, migration `20270101000000`), `plans.monthly_enabled` and `trial.enabled` **on** in production, iOS 1.8.0 (25) **in App Review** together with the monthly plan (manual release), Android 1.8.0 (23) waits for the owner's AAB upload in the Play Console; the yearly iPhone trial offer is set on the release day; `docs/handover.md` §97). Before: 2027-01-02 („7 Tage kostenlos“ on the welcome slide, Start, locked tabs and paywall, with a Lifetime notice: **test server and EAS `preview` only**; iPhone: TestFlight answers with US prices although the account is German, and the trial exists for Germany only, so the test build showed none (known TestFlight fault); USA added to the monthly trial for TestFlight, the plan is still sold in Germany only; a second tester's iPhone shows the monthly trial; bright line under the welcome photo fixed; `docs/handover.md` §96g). Before: 2027-01-01 (7-day store trial: **real Google Play purchase passed on the test server** (`f05dbe1`, switches `plans.monthly_enabled` and `trial.enabled` on there only); the monthly plan bought, renewed and cancelled there too, declined card and sticker push checked; a store refund now cancels the unpacked free sticker (§96c); iOS monthly plan with its trial prepared in App Store Connect, not submitted (§96d), **TestFlight 1.8.0 (24)** for its purchase test, `main` is 1.8.0 (§96f); open: the monthly trial on Android, the purchase on iOS; production server unchanged, production app got only the declined-card message as EAS Update (§96e); ws, minimatch and js-yaml advisories fixed, CI green; `docs/handover.md` §96, **next agent: start at §96a**). Before: 2026-12-24 (tracking number optional when ops marks an order as shipped, `park-shield.de` runs **`v1.0.22`** (= `9eac553`, no migrations), test server the same commit; app texts come with the next app version (owner decision); `docs/handover.md` §95). Before: 2026-12-24 (Christmas e-mail with `WEIHNACHT25` sent once to 8 sign-ups without a plan, owner decision; honour „Abmelden“ replies in `contact@`; `docs/handover.md` §94). Before: 2026-12-24 (Google Ads: Android campaign at 33 €/day for 2026-12-24 to 26, back to 10 €/day on 2026-12-27 by an automated rule; the iOS campaign also runs at 33 €/day, without an end; `docs/handover.md` §80 addendum). Before: 2026-12-23 (**Christmas campaign redesigned, back in production**: richer banner (gift icon,
snowflakes, a blue "Nur bis 1. Januar" date pill) and a generic yellow "-25 %" corner badge on any plan card a
coupon applies to (not Christmas-only); three new app icons (`gift`, `calendarEvent`, `snowflake`); verified
end to end on the same real Android device, then published to `production` on the owner's go-ahead —
`docs/handover.md` §94 addendum). Before: 2026-12-22 (**Christmas campaign live in production**: the paywall applies a 25 % store coupon
(`WEIHNACHT25`) automatically — no code to type — while a Christmas banner shows, 2026-12-23 through
1 January 2027 (date check, no server read, reverts by itself after); tested end to end on a real Android
device first (sideloaded preview build), then the production coupon was created directly via SQL (ops needs a
staff passkey this agent cannot hold; audited) and the app part published as an EAS Update to the `production`
channel — the first production channel update since 1.0.0, every release since had shipped as a full native
build; owner's explicit go-ahead in chat; `docs/handover.md` §94). Before: 2026-12-22 (**Meta Ads iPhone campaign published** (in Meta review right after): Meta for Developers app „ParkShield“ (`1877674586763720`, iOS platform, ad account authorised, no SDK) created, but Meta allows no iOS 14+ install campaign without its SDK, so (owner decision) a Traffic campaign „DE – iPhone – App Store Klicks (5 Tage)“ to `park-shield.de/app`, iPhones only, 10 €/day until 2026-12-27 01:50, published 2026-12-22 after the owner verified the ad account's phone number; `docs/handover.md` §93). Before: 2026-12-21 (**iOS 1.7.0 (22) live in the App Store** (approved and released 17:37); Firebase iOS app got its App Store ID, Ads account 673-601-8891 imports the iOS `first_open` as a Primary conversion; the iOS campaign is being built with the owner, `docs/handover.md` §91). Before: 2026-12-21 (Google Ads: Android campaign in account 205-243-7146 renewed at 8 €/day without end date (10 €/day from 2026-12-23 by an automated rule), with six new 15 s videos and 20 new images (the 16:9 „YouTube Ad 15s“ video was disapproved for Misleading Ad Design and removed); `docs/handover.md` §80 addendum). Before: 2026-12-21 (**release 1.7.0 started**: `park-shield.de` runs **`v1.0.21`** (= `2e48b31`, migrations `20261220000000`–`…0300`, pay first off); store builds iOS 1.7.0 (22) and Android 1.7.0 (22) from `2e48b31` against production; App Store Connect version 1.7.0 prepared (texts, privacy labels); `docs/handover.md` §90). Before: 2026-12-21 (**`park-shield.de` runs `v1.0.20`** (= `3fe853b`, one code from stock, server part only on top of `v1.0.19`; no migrations) and production `fulfillment.mode = from_stock` (owner's OK, audited); the owner still has to choose the sticker numbers on hand on production's stock page; `docs/handover.md` §89). Before: 2026-12-21 (**one code from stock on the test server** (`9621e14`): a new car gets the code of a real in-house sticker from the numbers chosen in ops → Aufkleber-Lager → „Nummern für neue Fahrzeuge“ (`stock.assign_range`, not set yet); ops packs that same sticker, no change-over; app text as EAS Update `preview`; production unchanged (`on_demand`), needs the owner's OK; `docs/handover.md` §89). Before: 2026-12-20 (**test server sticker orders from stock** (`fulfillment.mode = from_stock`, owner decision, audited; production still `on_demand`); app fixes as EAS Update `preview` `392763c`: readable header over a light car photo, open-alert count on the Start bell; `docs/handover.md` §88c). Before: 2026-12-20 (**owner TestFlight 1.7.0 (21) findings fixed** (`b8c7465`): „Demo beenden“ lands on the sign-up again, the demo „Aufkleber testen“ opens the scanner page, the demo push is retried once, sign-out removes the device (414 fixed); test server runs `b8c7465`, app part as EAS Update `preview`; `docs/handover.md` §88a). Before: 2026-12-20 (**simulator screen test of app 1.7.0** on iPhone 17 Pro and Android (normal + 360×640 dp): full flow works; 9 layout defects and the Android keyboard fixed (`f2f8534`…`f9083a0`), store-build checks listed in `docs/handover.md` §88; test server runs `138095b`, builds iOS 1.7.0 (21) → TestFlight and Android 1.7.0 (21) AAB for Play internal). Before: 2026-12-20 (**pay first built on `main`**: buy in the store sheet right after the welcome slides, then „Konto sichern“ (e-mail + code) before the app can be used; API (Tasks 1–8) and app (Tasks 9–13) behind `signup.pay_first`, off; not deployed; lawyer questions `LEGAL_REVIEW.md` §24, new texts `docs/pay-first-copy-changes.md`, App Review notes in `docs/store-listing.md`; final-review fix wave F1–F12 done, two more migrations `20261220000200` / `…0300`, four open owner decisions; `docs/handover.md` §87). Before: 2026-12-19 (**iOS 1.6.0 (19) released** in the App Store (automatic release, „Ready for Distribution“), tag `app-v1.6.0` = `6653e96`, `main` opened **1.7.0** (opt-in ad measurement); test server runs `86f5313`; TestFlight 1.7.0 (20) uploaded; `docs/handover.md` §85). Before: 2026-12-19 (**iOS Google Ads campaign with opt-in install measurement**: owner decision to replace the 3 € Google Android and 5 € Apple Ads campaigns by one 8 €/day Google campaign for iPhones; Android campaign paused, Apple Ads runs until the switch; app code for consent-based Firebase Analytics (iOS only, no IDFA) on `main` for 1.7.0, privacy policy §4 new; not deployed; `docs/handover.md` §85). Before: 2026-12-19 (Google Ads: a second owner account runs a 3 €/day app campaign without end date that the 13 € campaign crowds out; owner decision: leave both, the 13 € one ends after 2026-12-20, then only one campaign in one account; `docs/handover.md` §80 addendum). Before: 2026-12-19 (**production release 1.6.0**: `park-shield.de` runs **`v1.0.19`** (= `617e097`, migration `20261219000000` applied: e-mail-only sign-up, funnel counters, read-only demo, alarm chime for app ≥ 1.6.0); store builds iOS 1.6.0 (19) and Android 1.6.0 (20) from `6653e96` against production, **iOS 1.6.0 (19) and Android 1.6.0 (20) in store review, both released automatically on approval**; `docs/handover.md` §84). Before: 2026-12-19 (**app 1.6.0 on `main`**: short chime for alerts (own Android channel `alerts_v3`), the read-only demo with a fixed demo bar and short coach slides; test server deployed; builds to TestFlight and Play internal testing, production after the owner's test; `docs/handover.md` §84). Before: 2026-12-18 (**read-only app demo built on `main`**: the real screens with demo data and a real test alert from the real scanner page `/s/DEMO`; replaces the tour demo, the §82 release waits for it; `docs/handover.md` §83). Before: 2026-12-18 (**sign-up rebuilt on `main`, not deployed**: anonymous step counters, e-mail-only sign-up, optional SMS number after payment, welcome letter only with a sticker order, demo with a guided tour; lawyer approved the texts; release order in `docs/handover.md` §82). Before: 2026-12-18 (Google Ads app campaign: first day 5 installs for 8,19 €; budget raised to **13 €/day, end 2026-12-20**, still inside the 40,05 € credit; owner must pass Google's „Confirm it's you“ before 2026-12-30; `docs/handover.md` §80 addendum). Before: 2026-12-17 (**Google Ads app campaign „DE – Android – Installationen (Start)“ published** after the advertiser verification: 8 €/day, 2026-12-18…22, paid from the 40,05 € credit; `docs/handover.md` §80 addendum). Before: 2026-12-17 (Google Ads app campaign „DE – Android – Installationen“ rebuilt as a **draft** in Ads account 205-243-7146, capped at the existing 40,05 € credit (8 €/day, 2026-12-17…21); not published: advertiser verification, conversion link and billing are open; `docs/handover.md` §80 addendum). Before: 2026-12-16 (**iOS 1.5.0 (16) submitted for App Review** with the new store screenshots, manual release; Google Play screenshots in review; `docs/handover.md` §81). Before: 2026-12-16 (**new store screenshots**: Google Play in review, App Store version 1.5.0 created in App Store Connect with the new screenshots, live with the 1.5.0 release; `docs/handover.md` §81). Before: 2026-12-16 (`park-shield.de` runs **`v1.0.18`** (= `37be5e9`): the payment mail names a Lifetime purchase „ParkShield Lifetime (einmalig)“ instead of „Jahresabo“; test server runs `37be5e9`; `docs/handover.md` §79). Before: 2026-12-16 (**iOS 1.4.0 (15) released in the App Store**, Android 1.4.0 (18) on Google Play, tag `app-v1.4.0`, `main` opened **1.5.0**; `docs/handover.md` §79). Before: 2026-12-16 (**Android 1.4.0 (18) published on Google Play** (owner), tag `app-v1.4.0` = `544cddc`; iOS 1.4.0 (15) still in App Review, release and the 1.5.0 bump follow Apple's approval; `docs/handover.md` §79). Before: 2026-12-15 (**iOS 1.4.0 (15) submitted for App Review** (manual release); Android 1.4.0 (18) AAB to be uploaded by the owner in the Play Console; `docs/handover.md` §79). Before: 2026-12-15 (`park-shield.de` runs **`v1.0.17`** (= `1973711`): the alert sound for app ≥ 1.4.0, regex-free version check (CI green again); test server runs `1973711`; store builds 1.4.0 iOS (15) / Android (18) ready, not submitted; `docs/handover.md` §79). Before: 2026-12-15 (**store builds 1.4.0**: iOS (15) uploaded to App Store Connect, Android (18) AAB ready for the Play Console; not submitted; production server deploy `v1.0.17` (alert sound) must come first; `docs/handover.md` §79). Before: 2026-12-15 (app 1.4.0 on `main`: paywall „Später“, browsing without a plan, opt-in subscribe reminders and our own alert sound built, API part version-gated; tested on an Android phone (all but the Play purchase), test server runs `5959d7a`; not released; `docs/handover.md` §79). Before: 2026-12-12 (`park-shield.de` runs **`v1.0.16`** (= `e5c3fc5`): German captions for the „So geht's“ video on `/app`; test server runs `e5c3fc5`; `docs/handover.md` §78). Before: 2026-12-12 (`park-shield.de` runs **`v1.0.15`** (= `9a9470c`): product hero and „So geht's“ videos on `/app`, no migrations; test server runs `e61a856`; `docs/handover.md` §78). Before: 2026-12-11 (**store coupons on in production** (`promo.store_enabled`, audited), four real Apple codes created (25/50 %, yearly and Lifetime); no coupon yet; runbook `docs/runbooks/store-coupons.md`; `docs/handover.md` §76b). Before: 2026-12-10 (**iOS 1.3.0 (14) released in the App Store** and Android 1.3.0 (17) on Google Play, tag `app-v1.3.0`, `main` opened **1.4.0**; coupons still off in production; `docs/handover.md` §76b). Before: 2026-12-10 (**Android 1.3.0 (17) published on Google Play**, tag `app-v1.3.0` = `c5d603a`; iOS 1.3.0 (14) still in App Review; coupons off in production; `docs/handover.md` §76b). Before: 2026-12-10 (**iOS 1.3.0 (14) submitted for App Review** (manual release), coupons stay off in production during the review (owner decision), review notes disclose them as not active yet; **Android 1.3.0 (17) submitted for Google Play review** (owner upload); `docs/handover.md` §76b). Before: 2026-12-10 (store builds **1.3.0**: iOS (14) submitted to App Store Connect, Android (17) AAB ready for the Play Console; `docs/handover.md` §76b). Before: 2026-12-10 (`park-shield.de` runs **`v1.0.14`** (= `3a7cb6b`): store coupons in production with `promo.store_enabled` **off**, migrations `20261218000000`–`…0200` applied, Contabo snapshot `before-v1-0-14` taken before; next: production app builds 1.3.0 and store review, `docs/handover.md` §76b). Before: 2026-12-10 (test server runs **`3a7cb6b`**: a second store contract next to a lifetime is kept as `incomplete` and current instead of `expired`, automatic re-check after Apple's code sheet (EAS Update `preview`), ops setting labels, CI green again; `docs/handover.md` §76b). Before: 2026-12-10 (store coupons pass on iOS too: TestFlight 1.3.0 (13) with EAS Update `8981ae6` (sync Apple's code redemption to RevenueCat), Annual with `PSTEST50` at 9,99 € matched by reservation; `docs/handover.md` §76b). Before: 2026-12-10 (store coupons on a real Android device: 1.3.0 (16) from Play internal testing, Annual with `PSTEST25` bought at 14,99 € and matched by reservation; findings: Lifetime claim „NUR 2 € MEHR“, mixed price formats, yearly row not synced next to a lifetime one; `docs/handover.md` §76b). Before: 2026-12-09 (test server runs **`d1696c2`**: store coupons built (handover §76/§76a), migrations `20261218000000`–`…0200` applied, `promo.store_enabled` **on on the test server only** (audited), smoke test coupon `PSTEST25` (limit 5); production unchanged, switch off there). Before: 2026-12-09 (store coupons built (11 tasks, behind `promo.store_enabled`, off), release plan written: deploy order, App Review notes, lawyer questions, test cases; app 1.3.0 needs new store builds; not deployed, `docs/handover.md` §76). Before: 2026-12-09 (store coupons implementation plan written, `docs/superpowers/plans/2026-12-09-store-coupons.md`, waiting for the owner's review; owner decisions: one Apple code per tier, iOS in-app sheet). Before: 2026-12-09 (store coupons PoC report written, recommendation go with four changes; owner decisions open, design §14, `docs/handover.md` §75d). Before: 2026-12-09 (store coupons PoC P3 on iOS: Annual offer code redeemed in TestFlight (14,99 €, webhook carries the offer name, not the code); Lifetime blocked by an earlier purchase on the tester's Apple Account, `docs/handover.md` §75c). Before: 2026-12-09 (store coupons PoC P3 on Android passed: Annual 25 % (14,99 €, webhook `offer_code` = `coupon-25`) and Lifetime 25 % (21,99 €) bought as license tester and stored by the test server; normal paywall unchanged; iOS open, `docs/handover.md` §75b). Before: 2026-12-09 (test server runs `f7e903b`: store coupons PoC P2 (RevenueCat probe log, hidden app screen as EAS Update `preview` 1.2.0, needs new 1.2.0 test builds), `docs/handover.md` §75a). Before: 2026-12-09 (store coupons PoC step P1: tier-25 offers created in App Store Connect and Play (drafts, no codes, nothing live), RevenueCat product, ASC API key (App Manager) on production only, checked with Apple (HTTP 200), `docs/handover.md` §75). Before: 2026-12-07 (`park-shield.de` runs **`v1.0.13`**: new 80 × 80 stock sticker design for ops and the print partners, engine.io 6.6.13, `docs/handover.md` §73). Before: 2026-12-04 (runbook for making our own stickers, `docs/runbooks/sticker-production.md`, handover §72; first A4 sheet printed and approved by the owner). Before: 2026-12-04 (`park-shield.de` runs **`v1.0.12`**: ops prints our own stock stickers on A4 sheets, four per sheet with cut marks, `docs/handover.md` §71). Before: 2026-12-04 (`park-shield.de` runs **`v1.0.11`**: Instagram, TikTok and Facebook links in the website footer, `docs/handover.md` §70). Before: 2026-12-04 (**Android 1.2.0 (14) published on Google Play** (notification icon), `docs/handover.md` §68; social media links in the footer on the test server, §70). Before: 2026-12-04 (**Android 1.2.0 (14) in Google Play review** (notification icon, managed publishing), `docs/handover.md` §68). Before: 2026-12-03 (`park-shield.de` runs **`v1.0.10`**: Android push taps open the app again (no `click_action`), `docs/handover.md` §68). Before: 2026-12-03 (`park-shield.de` runs **`v1.0.9`**: App Store and Google Play badges on the home page and `/app`, the visitor's own store first; `APP_STORE_URL` / `PLAY_STORE_URL` set on both servers, `docs/handover.md` §48). Before: 2026-12-03 (**Android 1.0.0 (10) published on Google Play** (production, Germany only, full rollout), `docs/handover.md` §48). Before: 2026-12-03 (**Google Play production release 10 (1.0.0) approved**, Germany only; „Changes ready to publish“ until the owner presses „Publish“ (managed publishing), `docs/handover.md` §48). Before: 2026-12-02 (**iOS 1.1.0 released** in App Store Connect (it had waited as „Pending Developer Release“); the owner's **first real App Store purchase** (yearly) succeeded, `docs/handover.md` §61). Before: 2026-12-02 (`park-shield.de` runs **`v1.0.8`**: the ops print file for in-house stickers also in **80 × 50 mm** for the print partner's samples, `docs/handover.md` §62). Before: 2026-12-02 (**iOS 1.1.0 (11) approved and in the App Store** with the yearly subscription and Lifetime; tag `app-v1.1.0` = `06d7a5f`, `main` opened 1.2.0; still open: the owner's real purchase test from the store; `docs/handover.md` §61). Before: 2026-12-01 (**iOS 1.1.0 (11) submitted for App Review together with `parkshield_yearly`, its group and `parkshield_lifetime`** (all „Waiting for Review“, manual release); `docs/handover.md` §59). Before: 2026-12-01 (`park-shield.de` runs `v1.0.7`: ws 8.23.1 and minimatch 11.0.10 for the advisories of 2026-12-01, CI green; `docs/handover.md` §60). Before: 2026-12-01 (iOS **1.1.0 (11)** built and version 1.1.0 prepared in App Store Connect: the yearly and Lifetime store products were never submitted with 1.0, so the store app cannot sell yet; 1.1.0 submits them, and lists German as the app language; `docs/handover.md` §59). Before: 2026-12-01 (**iOS 1.0.0 (10) released in the App Store (Germany)**, tag `app-v1.0.0` = `5bc9b40` (build 10 + the `production` EAS Update), `main` opened 1.1.0; `docs/handover.md` §58). Before: 2026-12-01 (`park-shield.de` runs `v1.0.6`: the retention fallback marks a deletion request's database step and closes it; two requests from 2026-11-30 wait for their manual steps in ops; `docs/handover.md` §50). Before: 2026-12-01 (`park-shield.de` runs `v1.0.5`: account deletion works for owners with a sticker order, the „account deleted“ mail only after the delete; cross-spawn 7.1 for CI; `docs/handover.md` §50). Before: 2026-11-30 (`park-shield.de` runs `v1.0.4`: robots.txt and sitemap.xml, `docs/handover.md` §48). Before: 2026-11-30 (`park-shield.de` runs `v1.0.3`: account deletion help article for Google Play; Play App content complete, `docs/handover.md` §47). Before: 2026-11-30 (iOS 1.0.0 (10) submitted for App Review, manual release; `park-shield.de` runs `v1.0.2`). Before: 2026-11-30 (production runs `v1.0.1` with the App Review login on; store texts in `docs/store-listing.md`; `docs/handover.md` §45). Before: 2026-11-29 (launch in Germany only: App Store availability set; Play when production access opens). Before: 2026-11-29 (first production app builds: iOS 10 on TestFlight for the owner and his partner, Android 8 via internal app sharing once Google's keys exist; `docs/handover.md` §43). Before: 2026-11-29 (iOS build 9 with Firebase on TestFlight, push verified on the owner's iPhone). Before: 2026-11-29 (iOS build 7 receives no push (local build without the Firebase file); app shows it and asks for notifications right after the payment; `docs/handover.md` §42). Before: 2026-11-29 (`park-shield.de` now served by the production server (DNS switched, HTTPS, test server keeps only `test.park-shield.de`). Before: production server runs tag `v1.0.0` (`ca743d4`, server code = `401ab71` tested on the test server): `APP_ENV=production`, 40 migrations, all provider keys set, Caddy stopped until the DNS switch; `docs/handover.md` §41). Before: 2026-11-29 (complimentary access switched on on the test server (`complimentary.enabled` = true, audited) and the app part published as EAS Update to `preview` (Android and iOS, runtime 1.0.0); test server runs `401ab71`; `docs/complimentary-access.md` §13–17). Before: 2026-11-29 (complimentary access complete, not deployed). Before: 2026-11-29 (iOS 1.0.0 build 7 built locally with Xcode 27.2 and uploaded to TestFlight, with sticker first, one decal design and the ParkShield icon; `docs/handover.md` §36). Before: 2026-11-29 (production VPS reinstalled with the owner's SSH key and bootstrapped, production buckets `parkshield-prod-backups` and `parkshield-prod-audit` (Object Lock) created, CI green again with `229cd00`; next steps wait for Diyar; `docs/handover.md` §39a). Before: 2026-11-29 (production mode of `infra/single` ready: `Caddyfile.production`, `setup-env.sh --production`, tag-only deploys, own backup buckets; new Contabo VPS ordered, waiting for Contabo's identity check; `docs/handover.md` §39). Before: 2026-11-29 (no captcha in production: `CAPTCHA_PROVIDER=none`, `docs/handover.md` §38). Before: 2026-11-29 (EAS Update in the app (`expo-updates`, channels `preview` / `production`); only builds made from now on take updates; production plan: own server with `infra/single`, the test server stays; `docs/handover.md` §37). Before: 2026-11-29 (test server runs `cde52a0`: sticker order first in the app, one decal design for everyone (migration `20261215000000_one_decal_design` applied), no „Erledigt“ button; ParkShield app icon instead of Expo's template icon; Play internal testing release 7 (1.0.0) published with all of it; iOS build open (EAS iOS quota until 2026-12-01, or a local build with Xcode 27.1); `docs/handover.md` §36). Before: 2026-11-29 (Play internal testing: release 6 (1.0.0) published; TestFlight build 3 for internal testers; `docs/handover.md` §35). Before: 2026-11-29 (TestFlight: profile `testflight`, first build 1.0.0 (3) uploaded to App Store Connect; `docs/handover.md` §35). Before: 2026-11-29 (app explains the 4 steps and the next step after each one, end-to-end run on Android passed, `143c479`; needs a new EAS build; `docs/handover.md` §34). Before: 2026-11-28 (test server runs `6010672`: from-stock orders ship only after packing; `docs/handover.md` §33). Before: 2026-11-28 (NFC sticker end-to-end test with the owner passed on the test server (`0ff1fab`: pack form in ops); findings and open points in `docs/handover.md` §33). Before: 2026-11-28 (test server runs `cac8777`: one-page welcome letter in the new design with the real contract price (Lifetime 29,99 € once); older letters need „Neu erstellen“; `docs/handover.md` §32). Before: 2026-11-28 (test server runs `734f602`: the site icons on test.park-shield.de no longer ask for basic auth, so Chrome can replace the old cached shield; `docs/handover.md` §31). Before: 2026-11-28 (test server runs `11a941e`: Lifetime price 29,99 € under the hero price, also on `park-shield.de`; the app paywall part needs a new EAS build; `docs/handover.md` §30). Before: 2026-11-28 (app paywall redesigned: both buttons inside the plan card like the website; needs a new EAS build; `docs/handover.md` §29). Before: 2026-11-28 (test server runs `8527c19`: dark navy design on every page, also on `park-shield.de`; CI fixes; `docs/handover.md` §28). Before: 2026-11-28 (test server runs `51f1fc2`: home page in the dark navy design, also on `park-shield.de`). Before: 2026-11-27 (test server runs `9e984ff`: website QR + NFC section, new sticker image, FAQ and help article, also on `park-shield.de`; `docs/handover.md` §27). Before: 2026-11-27 (test server runs `7ab12cd`: owner sticker design in the batch print file). Before: 2026-11-27 (test server runs `d7aa1a5`: order status label „Verpackt“; test guide §12a for NFC stickers). Before: 2026-11-27 (test server: all test customers and their orders deleted on the owner's request, staff kept; `docs/handover.md` §27). Before: 2026-11-27 (test server runs `662a338`: NFC sticker stock, chip programming, change-over and stock overview live in ops and API; still `fulfillment.mode = on_demand`, no batch yet; `docs/handover.md` §27). Before: 2026-11-27 (NFC stickers: all five phases done locally (stock overview and lost batch last); not deployed; deploy steps in `docs/handover.md` §27). Before: 2026-11-27 (NFC stickers Phase 4 done locally: app sticker card and change-over notice, generic-sticker texts, legal wording question `LEGAL_REVIEW.md` §16; not deployed, needs an EAS build). Before: 2026-11-27 (NFC stickers Phase 3 done locally: old code works until the new sticker is tested or 14 days after shipping, migration `20261214000200_change_over`; not deployed). Before: 2026-11-27 (NFC stickers Phase 2 done locally: write, check and lock the chip in ops, only locked stickers can be packed, migration `20261214000100_nfc_tags`; not deployed). Before: 2026-11-27 (NFC stickers Phase 1 done locally: in-house batches with serial numbers, CSV/ZIP export, ops page „Aufkleber-Lager“, migration `20261214000000_nfc_stock`; not deployed; `docs/handover.md` §27). Before: 2026-11-27 (NFC sticker plan written, `docs/nfc-sticker-plan.md`, waiting for the owner's approval). Before: 2026-11-27 (NFC sticker decisions: generic sticker from own stock, one code, NTAG215, inside the glass; task in `docs/nfc-sticker-prompt.md`, nothing built yet). Before: 2026-11-27 (CI fix: app icon `moon`, `lifetime` in the mail template test; no deploy needed). Before: 2026-11-27 (test server runs `8890db7`: `/favicon.ico` with the current logo; `docs/handover.md` §26). Before: 2026-11-26 (test server runs `a97a688`: lifetime plan 29,99 € once live in API and website, migration `20261213000000` applied; the app button needs a new EAS build and the store products; `docs/handover.md` §25). Before: 2026-11-26 (lifetime plan code done). Before: 2026-11-26 (test server runs `288e6db`: home page with situations list, „Alles in Ihrer App“, decal card and privacy facts, live on `park-shield.de` too; `docs/handover.md` §24). Before: 2026-11-26 (test server runs `9618790`: „Bin gleich zurück“ live behind `VEHICLE_STATUS_ENABLED=true`, migration `20261212000000_vehicle_status` applied; the app part needs a new EAS build; `docs/handover.md` §23). Before: 2026-11-26 („Bin gleich zurück“ / Be right back, behind `VEHICLE_STATUS_ENABLED`: API, migration `20261212000000_vehicle_status`, scan page and app done; not deployed (needs the migration, `VEHICLE_STATUS_ENABLED=true` and a new EAS build); `docs/vehicle-status.md`, `docs/handover.md` §23). Before: 2026-11-26 (QA case file 1.1 for the external testers: every expected result checked, `docs/handover.md` §22). Before: 2026-11-26 (test server runs `cf1a6ca`: the scan page no longer asks for the test site's basic auth after „Senden“, `docs/handover.md` §21). Before: 2026-11-26 (test server runs `7c15291`: the QA fixes for web, ops and API are live; the app chip fix still needs a new EAS build). Before: 2026-11-26 (all 213 QA cases run locally: 189 Pass, 24 Blocked (devices, store builds, test-server providers), 0 Fail; 5 defects fixed, not deployed yet; `docs/handover.md` §20). Before: 2026-11-26 (NFC decal spec `docs/nfc-decals.md`, company block in the website footer; test server runs `f743aae`; `docs/handover.md` §19). Before: 2026-11-25 (first Google Play test purchase works: app from the internal test, license tester, active `play_store` subscription; `docs/handover.md` §17). Before: 2026-11-25 (Android test findings: no subscription was lost — withdrawn, moved and sandbox-expired; the app now says why a plan ended and names store purchase errors; Play's „item could not be found“ is a test set-up issue; `docs/handover.md` §17; test server runs `7726a04`, the app texts need a new EAS build). Before: 2026-11-25 (test server runs `162ec31`: one logo source, pages open at the top). Before: 2026-11-25 (QA decisions: the first „Sperren“ is not held by the 10-day wait, paywall, receipt print/PDF, localized page titles, worker warn; `docs/handover.md` §15b). Before: 2026-11-25 (full QA run on web, iOS, Android, e-mails and ops; fixes and open findings in `docs/handover.md` §15). Before: 2026-11-24 (`/aktivieren` → app, `/antwort` removed, first code never waits; `docs/handover.md` §14). Before: 2026-11-24 (app first, all four phases done incl. the app screens). Before: 2026-11-24 (phase 3: paid 3 € new code through Stripe). Before: 2026-11-24 (phase 2: new-code rules in the API). Before: 2026-11-24 (phase 1: the website lost sign-in, portal and checkout). Before: 2026-11-24 (`park-shield.de` DNS now on the server, Vercel no longer serves it). Before: 2026-11-24 (`__Host-` cookies; Vercel dropped, public pages of `park-shield.de` from the server). Before: 2026-11-24 (website e-mail change, trusted-contact clean-up migration, ops subscription source, Google Play pause; `docs/handover.md` §12). Before: 2026-11-22 (unified billing RevenueCat + Stripe and the personalised sticker, see §3)._

---

## 1. Go-live plan

| #   | Step                                                                           | State                                                      |
| --- | ------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| 1   | Rent the server (Contabo)                                                      | ✅                                                         |
| 2   | Server preparation and first test deploy                                       | ✅                                                         |
| 3a  | Code decisions for production                                                  | ✅                                                         |
| 3b  | Object storage (audit bucket, backups)                                         | ✅                                                         |
| 3c  | Real provider keys on the test server                                          | ✅ except **Friendly Captcha** (decision postponed)        |
| 3d  | Ops app on the server, full end-to-end test                                    | ✅ — production switch itself still open (see §5)          |
| 4   | Real keys for launch (Stripe **live**)                                         | open                                                       |
| 5   | Move `park-shield.de` DNS from Vercel to the server, legal texts, go live      | open                                                       |
| 6   | 100 QR decal designs with different phrases                                    | open                                                       |

## 1a. Single plan on the test server (2026-11-21/22)

Deployed `1e9bc1c` on 2026-11-21 (code = `e19a9e4`); migrations `20261206000000`, `…0100`, `…0200`
applied, all test subscriptions are `standard` / `annual`. All old test customers (7) were deleted on
2026-11-21 with their Stripe test subscriptions; the two staff accounts were kept.

Real run on https://test.park-shield.de (website in Chrome, app in the iOS simulator via Expo Go):

| Step | Result |
| ---- | ------ |
| Home page | only „ParkShield 20 € / Jahr inkl. 19 % MwSt.“, no Plus/Premium |
| Sign-up (website magic link, app 6-digit code) | ✅ |
| Name, address, required mobile number | ✅ landline rejected, real Twilio Verify SMS code accepted |
| Paywall and Stripe test payment (in the app) | ✅ subscription `standard`, `annual`, 365 days |
| Vehicle + QR code | ✅ one vehicle, add form hidden afterwards |
| Print | ✅ self-print free (80 × 80 mm, PDF/PNG/SVG); welcome print ordered free, next one shows 3 € |
| Scan + alert | ✅ „Genuine page: park-shield.de“, 110/112 hint, no alert e-mail |
| Escalation | ✅ reminder stage after 10 min, **one** SMS after 30 min, delivered |
| Block sender | ✅ app „Absender blockiert – Chat beendet“, scanner page „Der Chat wurde beendet“, timers cleared |
| Sperren + new code | ✅ four-fact dialog, old code „nicht aktiv“, „Neuen Code erstellen“ works, same design |

Not verified yet: push on a real device (needs the new EAS build, `docs/handover.md` §6), the 3 € paid
print. Open findings: `docs/handover.md` §6 item 6.

## 2. Test server

- **Contabo Cloud VPS** in Germany, Ubuntu 24.04. Address: the A record of `test.park-shield.de`.
- **Login:** SSH as `root` with a personal key only (passwords are off). ufw allows 22/80/443,
  fail2ban bans IPs after repeated failed logins. Every person uses **their own key**; keys are
  never shared or copied between people.
- **Stack:** `infra/single` (Docker Compose + Caddy) in `/opt/parkshield/src/infra/single`.
  Deploy with `infra/single/deploy.sh root@<server>` (see `infra/single/README.md`).
- **Secrets** live only on the server in `infra/single/server.env` and `.env` (never in git, never
  in chat). They are edited on the server, e.g.
  `ssh -t root@<server> 'nano /opt/parkshield/src/infra/single/server.env'`.
- **Test site:** https://test.park-shield.de, behind basic auth (`APP_ENV=ci`); the scanner flow
  and `/v1/webhooks/*` are exempt. Since 2026-11-24 `park-shield.de` (and `www`, 301 to it) points to
  this server, which shows only the public pages there (Caddyfile `{$PUBLIC_DOMAIN}`, `infra/single/README.md`
  „Public website on park-shield.de“); sign-in, portal, scanner and `/v1` redirect to the home page until
  go-live. The Vercel project is no longer used (delete it, see `docs/handover.md` §13).
- **Ops app (back office):** since 2026-11-18 at **https://ops.test.park-shield.de** (test server
  only): the test site's basic auth first, then your staff passkey. `OPS_BASE_URL` is that URL, so
  passkeys registered for `localhost` no longer work; each person needs a new invite. Undo before
  go-live (§4). Services `ops` (:3001) and `ops-api` (:4001) still listen on 127.0.0.1 only;
  public `/ops/*` on the main site answers 404. The SSH tunnel below was the way in until then:

  ```bash
  while true; do ssh -N -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -L 3001:127.0.0.1:3001 root@<server>; sleep 3; done
  ```

  then http://localhost:3001. Stop a local `npm run dev` first (it uses port 3001 too). Each staff
  member gets their own invite (`bash infra/single/ops-invite.sh <email> "<name>" <role…>` on the
  server) and registers their own passkey. Shared staff accounts are not allowed (audit log).
- **Object storage:** Contabo (`eu2`): bucket `parkshield-audit` (Object Lock, COMPLIANCE) and
  `parkshield-backups` (nightly encrypted `pg_dump`, 03:15, with a restore check). The backup
  encryption key is on the server and kept offline by the owner.

### Providers on the test server

| Provider         | State                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------- |
| Stripe           | **test mode** keys, single yearly price **19,99 €** (`STRIPE_PRICE_YEARLY` = `price_1UfUvLFjhnZQE717fgQNDj4f`, tax-inclusive, set and deployed 2026-11-25 with `674c6e9`; the old 20 € price stays for the 3 existing test subscriptions), webhook → `https://test.park-shield.de/v1/webhooks/stripe` (5 events), signed delivery verified |
| E-mail           | **Mailjet** (`MAIL_PROVIDER=mailjet`), tracking off per message, SPF + DKIM green        |
| SMS              | Twilio, sender ID `ParkShield`, Trust Hub business profile approved, delivery verified; Verify service for owners' and scanners' numbers (`TWILIO_VERIFY_SERVICE_SID`, 2026-11-21) |
| ~~WhatsApp~~     | **Removed 2026-12** (no Meta dependency; was: **Twilio** (`WHATSAPP_PROVIDER=twilio`, 2026-11-18): Meta business verified, sender `ParkShield` online, all 8 content templates approved (`ps_test` uses the `ps_test_v2_*` SIDs), sender webhook → `https://test.park-shield.de/v1/webhooks/twilio/whatsapp`. End-to-end test passed (link number, alert, reply button). Profile: logo, description, park-shield.de, contact e-mail. Photo alerts use `ps_alert_photos_test_*` (URL button to the test domain; submitted 2026-11-18). The chat header shows the number, not the name, until Meta grants an official business account (needs a messaging limit above 250) Before the removal, from 2026-11-18 ~20:15 every WhatsApp alert failed with Twilio 63112 (Meta disabled the WhatsApp Business Account); `eacc3b4` added the fallback to the next channel, which the dispatcher keeps for late SMS failures) |
| RevenueCat       | project „ParkShield“ (entitlement `parkshield_pro`, Test Store product `yearly`), v1 secret key and webhook → `https://test.park-shield.de/v1/webhooks/revenuecat` (Authorization secret in `server.env`), test event received 2026-11-22; App Store / Play apps not connected yet |
| Print            | `PRINT_PARTNER=manual`                                                                  |
| Support          | `SUPPORT_PROVIDER=email` → `contact@park-shield.de`                                      |
| Friendly Captcha | **fake** — not used in production (`CAPTCHA_PROVIDER=none`, 2026-11-29)                |

**Verified end to end (2026-11-15):** sign-up, Stripe test payment (Plus active), vehicle, scan,
e-mail and SMS delivery. Urgent alerts and tests go to all channels; normal alerts follow the
owner's channel order and stop at the first success.

### DNS (Strato)

Records in use: `test` A record, Mailjet validation TXT and `mailjet._domainkey`, root SPF TXT
`v=spf1 include:_spf.strato.com include:spf.mailjet.com ~all` (Strato's own SPF rule is switched
off on purpose). **Never touch** the existing DMARC (`p=reject`) and MX (`smtpin.rzone.de`)
records. Old SendGrid and Brevo records stay but are unused.

## 3. Decisions

- **Launch in Germany only (2026-11-29).** Owner decision: the apps are sold in Germany first; Austria and
  Switzerland later. Before adding them: the texts say „inkl. 19 % MwSt.“ and euro amounts (AT 20 %, CH 8,1 % in
  CHF, and the lifetime comparison is always formatted in euro), the lawyer approved German law only (CH is not
  EU), Stripe Tax is registered for Germany only (AT via OSS) and the 3 € sticker price does not cover shipping to
  CH. Done: App Store Connect → Pricing and Availability → **Germany only** („Available on App Release“). Google
  Play: the production track has no access yet (the personal developer account has to earn production access;
  see the org switch), so its countries are set to Germany when production opens. Still open in App Store Connect:
  the app price (Free) under Pricing.

- **Complimentary access (2026-11-29, all 5 phases done; on the test server since `401ab71` and switched on there; app part as EAS Update on `preview`).** Staff grant free full access by e-mail; design and the
  owner's decisions (refuse while a paid subscription is live, Influencer category now, claim only at
  sign-up/sign-in) in `docs/complimentary-access.md`. Backend done (migration `20261216000000`, setting
  `complimentary.enabled` off by default); ops page, e-mails and app next.

- **Production plan and owner answers (2026-11-29).** Production gets its **own new server** with `infra/single`
  in production mode; the test server stays as staging (`test.park-shield.de`). The owner reports that the
  **lawyer approved all legal texts** (AGB, Datenschutz, Widerruf and the open `LEGAL_REVIEW.md` questions);
  §17 (Expo updates, added the same day) still needs a check that it was part of it. **No Friendly Captcha**:
  production runs with `CAPTCHA_PROVIDER=none` (done the same day, `docs/handover.md` §38): no captcha on the
  scanner alerts, the website sign-in and the contact form; production starts without captcha keys. Google Play organisation
  verification: waiting for Google. **Stripe live** (2026-11-29, set up in the
  dashboard with the owner's approval): payments and payouts active, head office Germany; the only live product
  is „ParkShield“, yearly 19,99 € tax-inclusive = production `STRIPE_PRICE_YEARLY`
  `price_1UgxnSC3nTyUBPvPEioUgp8D` (the Lifetime 29,99 € and the 3 € print need no price ID; the old Plus /
  Premium products no longer show in the live catalogue); **Stripe Tax on**: Germany VAT registration (Small
  Seller), plan Tax Basic (0,5 % per taxed transaction), automatic tax on, the owner files the returns himself;
  payment methods on: Cards, Apple Pay, Google Pay, Link (everything else off); **SEPA Direct Debit** needs the
  owner's identity check (ID document + selfie) before it can be switched on; **PayPal** stays off for now;
  customer portal: cancellation and plan changes off; public details: website park-shield.de, terms
  `/agb`, privacy `/datenschutz`, support phone hidden on receipts (Stripe still prints it on bank statements),
  support address Monheimer Str. 24 shown. Still open: the live webhook (after the production server).

- **Lifetime plan 29,99 € once (2026-11-26).** Owner decision: besides the yearly 19,99 € the same plan
  can be paid once for 29,99 € (no renewal, nothing to cancel); kept at 29,99 € although only 10 € above
  one year. Shown as one yellow button under the yearly pay button (app and website), no second card.
  Code done (API, app, website; `docs/handover.md` §25); deployed to the test server 2026-11-26 (`a97a688`, migration applied, `/v1/plans` reports 2999). Store products
  `parkshield_lifetime` (App Store, Google Play) and the RevenueCat Lifetime package set up 2026-11-27.
  Open: new EAS build, App Store review screenshot, sandbox purchase test, lawyer `LEGAL_REVIEW.md` §15.

- **„Bin gleich zurück“ (2026-11-26).** Owner spec built behind `VEHICLE_STATUS_ENABLED`
  (`docs/vehicle-status.md`). Owner decisions the same day: the „Ich warte“ push carries no vehicle label
  (FCM rule) and every text uses „Sie“.

- **First „Sperren“ without the 10-day wait (2026-11-25).** Owner decision on the QA finding: while a
  vehicle has had only its first code and that code is locked, a new code (free once per subscription
  year, or 3 € with the printed sticker) is possible at once; every later new code waits 10 days as
  before (`docs/handover.md` §15b). Not deployed yet.

- **Price 19,99 € everywhere (2026-11-25).** Owner decision: the plan costs 19,99 € / year incl. 19 % MwSt.
  on the website, in the app (Stripe) and in the stores alike (was 20,00 € on Stripe and 19,99 € in the
  stores). Code default `PLAN_PRICE_CENTS` / setting `prices.plan_year_cents` = 1999; texts, AGB, help and
  tests updated. Test server done 2026-11-25 (new test price, deployed `674c6e9`); open: the same 19,99 € price in **live** mode before go-live;
  lawyer to confirm the AGB change (`LEGAL_REVIEW.md` §14 item 6 resolved: no channel difference any more).

- **App first, paid new code, 10-day cooldown (2026-11-24).** Owner decisions (task in four phases,
  `docs/handover.md` §14): registration, sign-in, the owner portal and billing live in the app; the
  website is the showcase plus scanner, help, legal pages and the flows that need no sign-in
  (`/kuendigen`, `/widerrufen`, `/v/*`, `/app/*`, `/.well-known/*`). Subscription billing is unchanged
  (RevenueCat in the stores, Stripe in the app). „Sperren“ stays free and immediate. A new code: free
  **once per subscription year after a „Sperren“**, otherwise **3 € = new code + printed and shipped
  sticker**, paid **only through Stripe** (physical product, never in-app purchase). At most one new code
  per vehicle every **10 days** (setting). After a payment the code is always issued; a refund never
  revokes it. **All four phases done 2026-11-24** (website; API rules, migration
  `20261211000000_code_issuances`; 3 € Stripe flow, migration `20261211000100_paid_new_code`, Customer
  360; app screens). Same day: `/aktivieren` and `/antwort` removed from the website (partner decals
  are set up in the app), no passkey UI on the website, the first code never waits. Not deployed yet:
  API deploy + new EAS build.
  Lawyer: `LEGAL_REVIEW.md` §14.
- **Vercel dropped, `__Host-` cookies (2026-11-24).** The website moves to our own server: until
  go-live the test server shows only the public pages on `park-shield.de` (Caddyfile `{$PUBLIC_DOMAIN}`);
  steps in `infra/single/README.md`. Session cookies carry the `__Host-` prefix on every https
  production origin (the test server too, after its next deploy: everyone signs in once more).
- **Unified billing and the personalised sticker (2026-11-22).** Option A: our backend is the
  entitlement hub — RevenueCat (App Store / Google Play) and Stripe webhooks update one `subscriptions`
  record (`provider`, unified status ACTIVE / CANCEL_SCHEDULED / BILLING_ISSUE / EXPIRED / REFUNDED /
  WITHDRAWN); app, website and scanner read only it. Subscriptions in the app via in-app purchase
  (RevenueCat), on the web via Stripe; 3 € prints always Stripe. The printed sticker is personalised
  (vehicle label + design, frozen at a confirmation step) and excluded from withdrawal (§ 312g Abs. 2
  Nr. 1 BGB); its value 3 € (`prices.sticker_value_cents`) is shown in the price and kept on a Stripe
  withdrawal after personalisation (formula in `docs/billing-unified.md` §4). Migration
  `20261208000000_unified_billing`. Open: RevenueCat/App Store/Play accounts and keys
  (`docs/handover.md` §8), lawyer `LEGAL_REVIEW.md` §12.
- **Single plan, app-only alerts, SMS escalation, Sperren, print (2026-11-21).** Task:
  `docs/single-plan-update-prompt.md`; progress and design notes: `docs/handover.md`. One plan
  „ParkShield“ 20 € / year incl. VAT for **one vehicle** (Plus/Premium removed; all test subscriptions
  moved to it and to yearly renewal — lawyer approval of yearly renewal reported 2026-11-21). Mobile
  number **required** and verified (Twilio Lookup + Verify). Alerts reach the owner **by app push only**
  (no alert e-mail); reminder push after 10 min, **one** SMS after 30 min (never in quiet hours, never
  for tests, cap 20 / month). **Trusted contacts removed** with their data. „Sperren“ creates no new
  code; a new code is free; self-print free; printed and shipped decal free once (welcome print), then
  3 €. „Absender blockieren“ ends the chat and the escalation. Scanner authenticity notice
  „Nur echt auf park-shield.de“; production `SCANNER_BASE_URL=https://park-shield.de`.
  Migrations `20261206000000_single_plan`, `20261206000100_owner_escalation`,
  `20261206000200_block_sender`. **Implemented and tested 2026-11-21** (API 505, app 148, E2E 111
  green, real-user run passed); **not deployed yet** — see §4 item 9 and `docs/handover.md` §6.
- **App redesign, sign-up with address, Face ID lock (2026-11-20/21).** Implemented as decided in
  `docs/app-redesign.md` §7 (tabs Start · Warnungen · Fahrzeuge · Konto, onboarding, sign-up before
  payment with name and address, blocking „Konto vervollständigen“ for old accounts, welcome letter
  always to the sign-up address and only automatic for new sign-ups, Face ID lock after
  `app.lock_after_seconds` = 300 s, alerts from notifications open unlocked). Checkout and renewal
  need the profile (API `profile_incomplete`), on the website too. New table `user_profiles`
  (migration `20261205000000_user_profiles`, every field encrypted). QA report:
  `docs/app-redesign-qa.md`; open legal points: `LEGAL_REVIEW.md` §8. **Deployed to the test server
  2026-11-21 (`afaebdb`)**: migration applied, `app.lock_after_seconds` = 300; the app itself needs
  a new build (EAS) to reach testers — Face ID works only in a development or store build.
- **Alert photos in both plans (2026-11-20).** „Fotos bei Warnungen“ is part of Plus and Premium:
  `photos.plans` defaults to `["plus","premium"]` (migration `20261203000000_photos_all_plans`) and
  both plans list it on the pricing page. The feature itself stays behind `ALERT_PHOTOS_ENABLED`
  until the launch checklist (§4a) is done. The owner can also report abuse from the app's alert
  screen; photo uploads are limited per network (`ratelimit.scan.upload_ip`) before the upload is read.
- **Opening the chat stops the owner reminder (2026-11-20).** An owner who opened the live chat had
  clearly seen the alert, yet still got the 3-minute reminder ("You have not responded"). Now
  `ChatService.open` clears `remind_at`. The escalation to trusted contacts is unchanged: the owner
  may write "I can't come", so only „Ich komme" acknowledges the alert and stops the chain.
- **E-mail → Mailjet (2026-11-15).** SendGrid has no free plan; Brevo rewrites links and adds an
  open pixel and turns that off only for Enterprise. Our privacy policy promises no tracking and
  magic links must not pass through a tracking redirect.
- **Support desk (2026-11-16).** Contact form by e-mail until shortly before the paid beta, then
  Zammad Cloud Starter (1 agent, German data centre). No ticket system of our own (it is on the
  "will not build" list; it would need an ADR).
- **Ops app (2026-11-16).** Always German, dashboard with counts per permission
  (`GET /ops/v1/overview`, audited). The owner's staff account holds superadmin + admin +
  abuse_moderator (all 15 permissions; since 2026-11-18 admin also has the 2 letter permissions).
- **The app is the whole portal, with Stripe in the app (2026-11-19).** Every `/konto/*` page exists in
  the app with the website's texts; the subscription is paid on Stripe's page inside the app (owner's
  choice, App Store review risk in `LEGAL_REVIEW.md` §7). On the test server, API calls with the app's
  bearer session pass Caddy's basic auth (`infra/single/Caddyfile`).
- **Welcome letter (2026-11-18).** Printed letter for every new customer (paid + first vehicle),
  downloaded in ops and posted. Staff who print letters and QR codes see full name, address,
  plate and code: new permission `letters.print` (admin, fulfillment; not support), every
  preview and download audited. Address = decal-order shipping address, else Stripe billing
  address (stored only in the encrypted letter snapshot). PDF via pdfkit (no Puppeteer/Chromium).
  Live on the test server since 2026-11-18 (`7029997`, migration `20261130000000_welcome_letters`).
  Customers who already had a paid plan and a vehicle get no automatic letter (no event was
  queued for them): use „Neu erstellen“ on their customer page. Open: lawyer check of letter
  content and footer (`LEGAL_REVIEW.md` §6).
- **Renewal for consumers → yearly (2026-11-18).** The owner chose `renewal.mode_b2c = annual`
  (now the code default): 10 € / 15 € charged once a year; a cancellation ends the contract at the
  end of the paid year, nothing is charged after that. Chosen knowing that § 309 Nr. 9 BGB makes a
  12-month tacit extension likely invalid for consumers; the lawyer must confirm
  (`LEGAL_REVIEW.md` §1). Stripe needs no change (yearly prices only, portal cancellation off).
  Existing test subscriptions on the test server keep `monthly_after_first_term`.

## 4. Undo before go-live

Relaxed only for testing on the test server. Restore every item before step 5:

1. **Scanner wait between alerts** is 1 minute for testing (`app_settings` key
   `ratelimit.alert.scanner_vehicle` = `{"max":1,"windowSeconds":60}`). Restore the 15-minute
   default: `DELETE FROM app_settings WHERE key = 'ratelimit.alert.scanner_vehicle';` and restart
   `api` and `worker`. Since 2026-11-26 (external testers) also raised: `ratelimit.alert.scanner_vehicle_day`
   (50/day), `ratelimit.alert.scanner_global` (60/h), `ratelimit.alert.vehicle` (100/day),
   `ratelimit.alert.phone_vehicle` (1/min) and `ratelimit.alert.phone_vehicle_day` (50/day). Restore all with
   `DELETE FROM app_settings WHERE key LIKE 'ratelimit.alert.%';` (code defaults: 2/h, 3/day, 6/h, 20/day,
   2/h, 3/day).
2. **Test stack mode:** `APP_ENV=ci`, `SITE_NOINDEX=1` and Caddy basic auth. Production needs
   `APP_ENV=production`, no basic auth, a real captcha and Stripe **live** keys.
3. **Alert photos** are switched on for testing: `ALERT_PHOTOS_ENABLED=true` in `server.env` and
   `app_settings` key `photos.plans` = `["plus","premium"]`. For launch: off until the legal review
   (`LEGAL_REVIEW.md` §5) and the launch checklist (§4a), then on for Plus and Premium (the default
   since migration `20261203000000_photos_all_plans`; the setting needs no change).
4. Impressum and legal pages reviewed by the lawyer; then remove `SITE_NOINDEX` and the `X-Robots-Tag`
   line of the Caddyfile's public `park-shield.de` block.
5. **WhatsApp removed** (2026-12): delete `WHATSAPP_PROVIDER`, `TWILIO_WHATSAPP_FROM`,
   `TWILIO_CONTENT_*` and `D360_*` from `server.env`; disconnect the WhatsApp sender in Twilio.
6. **App push**: Firebase project and `FCM_*` in `server.env` (real production refuses to start
   without them); Caddy now also lets `/v1/app/*`, `/v1/socket.io`, `/v1/contacts/*`, `/k/*`, `/app/*`
   and `/.well-known/*` past basic auth (the native app cannot send basic auth).
7. **Ops app on a public subdomain** (`ops.test.park-shield.de`, 2026-11-18): production keeps the
   back office off the internet (VPN only, AD-01). Remove the `{$OPS_DOMAIN}` block from the
   Caddyfile and `OPS_DOMAIN` from `.env`, point `OPS_BASE_URL` at the VPN-only address, invite
   staff again (passkeys bind to that host) and delete the `ops.test` DNS record
   (`infra/single/README.md`, "Test server: ops app on its own subdomain").

8. **Sign-up with name and address** (live on the test server since 2026-11-21): existing test
   accounts are asked for name and address on the next app start and before any website checkout.
   Before go-live: the privacy policy needs the new section on name/address (`LEGAL_REVIEW.md` §8),
   and the store privacy labels must list name and address.

11. **„Bin gleich zurück“ (2026-11-26):** `VEHICLE_STATUS_ENABLED=true` in `server.env` on the test
   server. Production: the owner decides whether it is on at launch (`docs/vehicle-status.md`).

10. **RevenueCat (2026-11-22):** `REVENUECAT_SECRET_KEY` and `REVENUECAT_WEBHOOK_AUTH` must be set
   (real production refuses to start without them); App Store / Play products live, sandbox off.

9. **Single plan (2026-11-21):** on the test server done 2026-11-21: `STRIPE_PRICE_YEARLY` (20 €, test
   mode) set and the old `STRIPE_PRICE_PLUS_*` / `STRIPE_PRICE_PREMIUM_*` removed, `TWILIO_VERIFY_SERVICE_SID`
   set, new EAS build made. **Before go-live:** a live 19,99 € price, `SCANNER_BASE_URL=https://park-shield.de`
   and, if decals with `pkshd.de` exist, a 301 from `pkshd.de/s/*` to `park-shield.de/s/*`.

## 4a. Launch checklist

Tick each item (with the date) before go-live; alert photos stay off (`ALERT_PHOTOS_ENABLED=false`)
until all three are done.

- [x] **Captcha:** none in production, owner decision 2026-11-29 (`CAPTCHA_PROVIDER=none`); photos
      then rely on the rate limits, the phone check and Protected Mode.
- [ ] **Privacy policy section `/datenschutz#warnfotos` exists** (text comes from the lawyer). The
      scanner page's camera notice already links to it (`LEGAL_REVIEW.md` §5).
- [ ] **DPIA decision documented** (a DPIA or a written threshold assessment, `LEGAL_REVIEW.md` §5).

## 5. Next steps

1. ~~Contabo identity check~~, bootstrap and buckets done 2026-11-29 (`docs/handover.md` §39a).
2. Production set-up with `infra/single/README.md` „Production“: tag `v1.0.0`, `setup-env.sh --production`,
   live keys, the first start and backups (every 6 hours, restore check ok) done 2026-11-29
   (`docs/handover.md` §41); backup key in the owner's password manager and the first staff account (passkey) done too;
   still open: `complimentary.enabled` decision (off by default).
3. Owner: SEPA identity check in Stripe (`VEHICLE_STATUS_ENABLED=true` in production, decided 2026-11-29).
4. ~~DNS switch of `park-shield.de` to the production server~~ and ~~live webhooks (Stripe, RevenueCat)~~
   (2026-11-29); next: a real payment + refund.
5. ~~Production app builds~~ (iOS 10, Android versionCode 8) and the iOS store page done 2026-11-30; **iOS 1.0.0 (10)
   approved and released 2026-12-01** (tag `app-v1.0.0`); **iOS 1.1.0 (11) with both store products approved
   2026-12-02** (tag `app-v1.1.0`, next version 1.2.0 on `main`, `docs/handover.md` §49/§58/§61); next: the owner's real
   purchase from the App Store (§61). Android: **1.0.0 (10) published on Google Play 2026-12-03** (production, Germany only, §48); **1.2.0 (14) published 2026-12-04** (notification icon, §68). **1.4.0 (18) published 2026-12-16** (paywall „Später“, reminders, own alert sound, §79; tag `app-v1.4.0`); iOS **1.4.0 (15) released 2026-12-16**; `main` is 1.5.0.
6. 100 decal designs.

## 6. Working together

- **Before you start:** `git pull`. Push small commits to `main`; pull again before pushing.
  Agree who works on which area so two people do not edit the same files at once.
- **Deploying:** push to `main`, then `infra/single/deploy.sh root@<server>`. It ships exactly
  `origin/main` (never your local files), refuses anything that would roll back what is live, lets
  only one person deploy at a time and logs every deploy on the server (`/opt/parkshield/deploys.log`).
  Details in `infra/single/README.md`. Tell the others when you deploy.
- **Releasing app versions** (store vs. test builds, EAS Update channels, hotfixes, version bumps): follow
  `docs/handover.md` §49.
- **Manual test of every feature on the test server:** [`docs/test-guide.md`](test-guide.md).
- **Secrets:** never in git, chat or messengers. Locally each person has their own `.env`
  (`npm run dev` creates it and every provider falls back to a fake). Provider accounts (Stripe,
  Twilio, Mailjet, Contabo, Strato) invite each person as a team member with their own login.
- **Local E2E with real keys in `.env`:** start dev with the provider keys emptied so the fakes are
  used, in Git Bash (PowerShell drops empty variables, and the real keys from `.env` come back):
  `STRIPE_SECRET_KEY= STRIPE_WEBHOOK_SECRET= FRIENDLY_CAPTCHA_SITEKEY= FRIENDLY_CAPTCHA_API_KEY= NEXT_PUBLIC_FRIENDLY_CAPTCHA_SITEKEY= TWILIO_ACCOUNT_SID= TWILIO_AUTH_TOKEN= MAILJET_API_KEY= MAILJET_SECRET_KEY= ALERT_PHOTOS_ENABLED=true npm run dev`.
  Without the two `MAILJET_*` the test e-mails go out through the real Mailjet; without
  `ALERT_PHOTOS_ENABLED=true` the photo E2E (`e2e/tests/alert-photos.spec.ts`) is skipped.
- **AI agents:** read `AGENTS.md` and this file first, verify facts on the server instead of
  trusting notes blindly, and update this file when a step is done. The owner wants answers in
  Arabic, one step at a time, asking before the next step.
