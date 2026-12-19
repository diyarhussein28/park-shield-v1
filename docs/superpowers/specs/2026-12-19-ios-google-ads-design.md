# iOS Google Ads campaign with opt-in install measurement — design

_2026-12-19. Owner decisions in this conversation; everything marked „our call“ was proposed by the agent and
can be corrected._

## 1. Intent and why

The owner wants to stop the two small store-ad campaigns and put their combined budget, **8 € a day**, into **one
Google Ads app campaign for iPhones only**, built to professional standards (best videos, best images, good texts,
the right audience signal), for the best reach among iPhone users in Germany. Reason: most downloads come from iOS
(104 of 117 store downloads by 2026-12-17), and Google reaches iPhone users on YouTube, Search, Discover and in other
apps.

A Google app campaign for iOS can only optimise for installs if Google Ads receives an install conversion
(`first_open`) from the iOS app. Today the app has **no analytics or advertising SDK** (`apps/mobile/app.config.ts`,
„No analytics or advertising SDKs“), so this work adds **Google Analytics for Firebase to the iOS app, switched on
only after the user agrees** (owner decision: „mit Sammlung der Einwilligung“). The owner reports that the lawyer
approved adding the analytics library in advance (2026-12-19).

State before this work (checked 2026-12-19):

- Google Ads, account on the Google account `fplcopilot.review` (Chrome `authuser=2`): app campaign
  „DE – Android – Installationen“, 3 €/day, 12 installs for 7,55 € (≈ 0,63 € each). **Paused 2026-12-19** (owner
  instruction).
- Apple Ads: „DE – Suche – Allgemein“, 5 €/day, 6 installs for 8,03 € (≈ 1,34 € each). Still running.
- The second Google Ads account (205-243-7146) runs „DE – Android – Installationen (Start)“ until 2026-12-20 on its
  own (credit only); not touched here.
- iOS 1.6.0 (19) is in App Review with automatic release; `main` is at version 1.6.0.

## 2. Goals, non-goals, anti-goals

**Goals**
- One Google Ads app campaign for the iOS app (App Store id `6838108115`), Germany, German, 8 €/day, that optimises
  for installs and reports them.
- The iOS app reports installs to Google only for users who said yes, with as little data as possible.
- Privacy policy, website claims, store texts and Apple's privacy labels stay true.
- No day without iOS ads in between: Apple Ads runs until the Google iOS campaign starts.

**Non-goals**
- Analytics on Android (the Android app stays without any analytics; the Android campaign is paused).
- In-app events beyond what Firebase logs automatically (no sign-up or purchase conversions now; possible later for
  target-CPA bidding, needs its own decision).
- Apple's tracking permission prompt (ATT) and the advertising ID (IDFA).
- Remarketing, ad personalisation, audiences built from app users.

**Anti-goals (failure even if it „works“)**
- Any Firebase Analytics data leaves the phone before the user agrees.
- Any personal data reaches Google: account id, e-mail, name, plate, vehicle, alert content, push token.
- The website or the stores still say „keine Analyse-Tools“ / „kein Tracking“ without qualification.
- Apple rejects 1.7.0 because the privacy labels or texts do not match the binary.
- Saying no is harder than saying yes (dark pattern).

## 3. Constraints

- Firebase Analytics is a **native module**: it needs a new store build (**1.7.0**) and App Review; EAS Update
  cannot deliver it. Per `docs/handover.md` §49, `version` in `app.config.ts` stays 1.6.0 while 1.6.0 waits for
  review; it is raised to 1.7.0 after 1.6.0 is released (automatic on approval). Development can start before that.
- App stack: Expo SDK 58, `@react-native-firebase/app` + `messaging` 27.1.1 (Firebase iOS SDK through Swift
  Package Manager, `useFrameworks: 'dynamic'`), `firebase.json` in `apps/mobile` already holds the messaging keys.
- Firebase project `parkshield-f4861` lives on the Google account `and2222row` (Chrome `/u/9/`); the Google Ads
  account with billing lives on `fplcopilot.review`. Linking them needs one Google account with admin rights on
  both: **owner step** (add one account to the other).
- All UI text through i18n (`de` first, `en` same keys), „Sie“. Accessibility rules of `AGENTS.md` §8 apply.
- Hard rules of `AGENTS.md` §8: no personal data in logs; settings from `app_settings`.
- One small server change: the API accepts only known funnel step names (`packages/shared/src/funnel.ts`), so the
  two new steps (§5.2) must reach production (a new `v1.0.x` tag) **before** 1.7.0 goes live.
- After Google Analytics is enabled for the Firebase project, a **new `GoogleService-Info.plist`** must be
  downloaded and stored as the EAS secret file (the current one has analytics disabled) before the 1.7.0 builds.
- Budget: 8 €/day on the existing billing of the `fplcopilot.review` Ads account.

## 4. Approaches considered

| | Approach | Trade-off | Verdict |
| --- | --- | --- | --- |
| A | **Firebase Analytics in the iOS app, opt-in** (`@react-native-firebase/analytics`) | Reuses the Firebase project and library family already in the app; Google Ads imports `first_open` directly; SKAdNetwork registration is built in. Needs a store build and new legal texts. Measures only consenting users (Google fills gaps by modelling). | **Chosen** (owner) |
| B | Third-party attribution partner (AppsFlyer, Adjust …) | Extra vendor and cost, more data shared, more legal text, same consent need. | Dropped |
| C | No SDK: Google Demand Gen campaign to the App Store page, iOS only | Works today without a build, but Google can only optimise for clicks and cannot see installs. | Rejected by the owner |
| D | Google's App Conversion Tracking API from our server | Needs device advertising identifiers from the app, which we will not collect. | Dropped |

## 5. Design — the app (iOS 1.7.0)

### 5.1 Library and configuration
- Add `@react-native-firebase/analytics` 27.1.1 and its Expo config plugin entry (only when the Firebase files are
  present, like `messaging`).
- **Linked on iOS only** (our call): Android does not link the module (e.g. `react-native.config.js`
  `platforms.android: null`), so the Android app and its Play data-safety form are unchanged. JavaScript calls are
  guarded by `Platform.OS === 'ios'`.
- **No advertising ID** (our call): build with RN Firebase's „without Ad ID support“ variant so the AdSupport
  framework is not in the binary; the exact switch for the SPM setup of RNFB 27 is the builder's to find and
  verify (check that the built `.app` does not link AdSupport).
- `firebase.json` (`react-native` block), our call:
  - `analytics_auto_collection_enabled: false` — nothing is collected or sent until consent.
  - `google_analytics_adid_collection_enabled: false`, `analytics_idfv_collection_enabled: false`.
  - `google_analytics_automatic_screen_reporting_enabled: false`.
  - consent defaults all denied: `analytics_default_allow_analytics_storage`, `…_ad_storage`, `…_ad_user_data`,
    `…_ad_personalization_signals` = `false`.
  - `google_analytics_registration_with_ad_network_enabled: true` (SKAdNetwork registration once collection is on).
- `Info.plist` (`app.config.ts` `ios.infoPlist`): `SKAdNetworkItems` with Google's network id
  `cstr6suwn9.skadnetwork`.

### 5.2 Consent
- One device-level value `adMeasurement`: `granted` | `denied` | unset. Our call: stored in the **app's own
  storage that iOS deletes with the app** (not the Keychain, which survives a reinstall), so it lives exactly as
  long as Firebase's own collection setting and every new install is a new first launch that asks again. **Kept on
  „Abmelden“** like the language (a device choice, not an account choice).
- **When asked:** on iOS, when no `adMeasurement` value is stored, nobody is signed in and the Keychain
  `onboarded` flag is not set, as its own screen right before the welcome slides (route `/messung`, added to the
  public routes and to `gateTarget()` in `src/app/_layout.tsx`). Users who already use the app are **not asked**
  (they are signed in or onboarded; their install is long past, measuring them has no ad value): analytics stays
  off for them unless they switch it on themselves. Refined while planning: app storage alone cannot tell an
  update from 1.6.x apart from a reinstall, so the Keychain flag decides; a reinstall on the same iPhone (the
  Keychain survives it) is therefore not asked, and someone who signs out without ever having chosen is asked once
  on the next onboarding.
- **Changing the choice without an account** (our call, after the builder check): `/messung` is a public screen
  reachable at any time, also without signing in, through a small link „Datenschutz-Einstellungen“ on the welcome
  slides and on the sign-in screen. Signed-in users also have the switch in Konto → Daten. Withdrawing is therefore
  as easy as agreeing (Art. 7 Abs. 3 DSGVO) for people who never register.
- **Screen** (German source, „Sie“, final wording in i18n; English twin):
  - Title: „Dürfen wir unsere Werbung messen?“
  - Text: „Wir möchten sehen, ob unsere Anzeigen bei Google funktionieren. Wenn Sie zustimmen, meldet die App
    Google Analytics für Firebase, dass sie installiert und geöffnet wurde – ohne Ihren Namen, Ihre E-Mail-Adresse,
    Ihr Kennzeichen oder eine Werbe-ID. Sie können Ihre Wahl jederzeit in der App ändern: unter
    „Datenschutz-Einstellungen“ oder, wenn Sie angemeldet sind, unter Konto → Daten.“
  - Two buttons of **equal size and weight**: „Zustimmen“ and „Ablehnen“. A link to the privacy policy section.
  - No pre-selection, no „later“ that counts as yes, no repeat question after „Ablehnen“.
- **On „Zustimmen“:** `setConsent({ analytics_storage: granted, ad_storage: granted, ad_user_data: granted,
  ad_personalization: denied })`, then `setAnalyticsCollectionEnabled(true)`.
- **On „Ablehnen“ or unset:** collection stays off; nothing is sent.
- **Konto → Daten** (`src/app/daten.tsx`), iOS only: a row „Werbemessung (Google)“ with the current choice and
  „Ändern“, which opens `/messung` (one screen for every change). „Ablehnen“ → collection disabled, consent denied,
  `resetAnalyticsData()` (deletes the app instance id on the device).
- **Anonymous consent counts** (our call): two new funnel steps `measure_yes` / `measure_no` in
  `packages/shared/src/funnel.ts` (existing anonymous daily counters, no identifier), so we know the consent rate
  without analytics.
- No custom events, no user id, no user properties, no screen names — ever (one exception, only as the fallback in
  §5.3: the parameterless event `ad_consent`). A unit test fails if `setUserId` or `setUserProperty` is called
  anywhere in the app, or `logEvent` with any other name or with parameters.
- Demo mode changes nothing (no events either way).
- **Builds without the native module** (our call): while `main` is still 1.6.0, `preview` updates reach 1.6.0
  test builds that do not contain Firebase Analytics. The analytics code checks that the native module exists and
  otherwise does nothing (no crash, no consent screen).

### 5.3 Must be verified on a real build before release
- `first_open` arrives in Firebase (DebugView or Realtime) **when the user agrees on the first launch**, i.e. after
  collection is switched on a few seconds after launch. Firebase's documentation does not say whether it does.
  **Fallback, our call (after the builder check):** if `first_open` does not arrive, the app logs exactly one
  event without parameters, `ad_consent`, at the moment of „Zustimmen“, and that event is imported into Google Ads
  as the campaign's conversion (bidding for that in-app action). Nothing is sent before consent either way;
  starting Firebase before consent with „denied“ defaults is ruled out (anti-goal). The check runs on the TestFlight
  build **before** the production build, so the fallback is a JavaScript change in the same 1.7.0 and costs no
  extra store build.
- Nothing reaches Google before consent and after „Ablehnen“ (network check with a proxy or the Firebase debug log).
- The binary has no AdSupport framework; App Store Connect's upload warns about nothing new.

### 5.4 Tests
- Unit tests for the consent module (Firebase mocked), the routing to `/messung` on a first iOS launch only, the
  Konto switch, and the „never `logEvent`/`setUserId`/`setUserProperty`“ guard.
- i18n parity, accessibility (24 px targets, contrast) as usual.

## 6. Design — texts outside the app

- **Privacy policy** (`packages/shared/src/legal-content.ts`, `de` and `en`): new paragraph „Werbemessung in der
  iPhone-App (nur mit Ihrer Einwilligung)“: Google Analytics für Firebase, Google Ireland Limited; what is sent
  (app instance id, install and app-open events, device model, iOS and app version, country/region derived by
  Google, attribution to a Google ad click; no IDFA, no name, e-mail, plate or account id); purpose (measuring our
  Google Ads campaigns); legal basis Art. 6 Abs. 1 lit. a DSGVO and § 25 Abs. 1 TDDDG; retention 2 months in Google
  Analytics; transfer to the USA (EU-US Data Privacy Framework, standard contractual clauses); how to withdraw
  (Konto → Daten). Google added to the list of recipients. Text marked `TODO [LEGAL REVIEW]` until the lawyer has
  seen the final wording.
- **Website claims** (`packages/i18n`): „Server in Deutschland · Keine Werbung · Kein Tracking“ and „Keine Werbung,
  keine Analyse-Tools, kein Tracking“ become true again, our call: „Server in Deutschland · Keine Werbung · Kein
  Tracking ohne Ihre Einwilligung“ and „Keine Werbung. Analyse nur mit Ihrer Einwilligung.“ (exact wording in i18n,
  `en` twin).
- **App Store description** for 1.7.0 (`docs/store-listing.md`, entered in App Store Connect): „kein Tracking“ →
  „kein Tracking ohne Ihre Einwilligung“. Google Play listing unchanged (Android has no analytics).
- **App Store privacy labels** (App Store Connect, before submitting 1.7.0): add the data types Firebase Analytics
  collects per Firebase's published App Store guidance (e.g. Device ID = app instance id, Product Interaction,
  Coarse Location if applicable), „not linked to the user“, purposes Analytics and Developer's Advertising or
  Marketing, **not used for tracking**; the builder confirms each type against Firebase's guidance and records the
  final list in `docs/store-listing.md`.
- **`LEGAL_REVIEW.md`**: new section „Opt-in ad measurement in the iOS app“ with this setup, the owner's report of
  the lawyer's prior approval (2026-12-19) and the open point: the lawyer confirms the final consent text and policy
  paragraph.

## 7. Design — Google side

1. **Firebase / Google Analytics** (account `and2222row`, project `parkshield-f4861`): enable Google Analytics for
   the project → new property „ParkShield App“ (Germany, EUR, Europe/Berlin). Settings, our call: data retention
   2 months, Google signals off, granular location and device data off for the EU, data sharing only what the
   Google Ads link needs.
2. **Access** (owner step): give one Google account admin rights on both the Firebase project and the Google Ads
   account (e.g. invite `and2222row` as admin in Google Ads → Admin → Access and security).
3. **Link** Firebase to Google Ads; import the iOS `first_open` as a **Primary** conversion („App installs“).
4. **Campaign „DE – iOS – Installationen“** (app campaign, app installs, iOS, app id `6838108115`):
   - Germany, people **in** the location (presence), German, **8 €/day**.
   - Bidding: install volume without target cost per install at the start; once about 30 installs are recorded,
     the agent proposes a target cost per install from the real numbers (owner decides).
   - **Assets chosen from evidence, not taste:** read the paused Android campaign's asset report (Google's „Best /
     Good / Low“ label per video, image and text) and the YouTube views of the unlisted videos; keep the best,
     drop „Low“. At least one video each in 16:9, 9:16 and 1:1; images in 1.91:1, 1:1 and 4:5, re-rendered with
     **iPhone** screenshots (the approved App Store set in `.local/marketing/app-store-2026-12/`) where the current
     ad images show the Android app; 5 headlines (≤ 30 characters) and 5 descriptions (≤ 90 characters), „Sie“, rewritten for iPhone
     users. Same audience signal „Autofahrer DE – Parken & Falschparker“. Target ad strength „Excellent“, at least
     „Good“.
   - Built and submitted for Google's ad review as soon as the conversion action exists, with the **start date =
     the day 1.7.0 is live in the App Store**.
5. **Launch day:** 1.7.0 released, a test install from the App Store shows `first_open` in Firebase after
   „Zustimmen“, the campaign starts, **Apple Ads „DE – Suche – Allgemein“ is paused** the same day.
6. **Docs:** `docs/handover.md` (new section), `docs/status.md`, a check of installs and cost per install after 7
   days with the owner.

## 8. Order of work

1. App code, texts and tests on `main` (version stays 1.6.0 until 1.6.0 is released).
2. After 1.6.0 is released: version 1.7.0, TestFlight build against the test server, the checks of §5.3.
3. Privacy policy, website claims and the two funnel step names deployed (test server, then a production tag)
   before 1.7.0 goes live.
4. Firebase Analytics, access, link and conversion (§7 1–3) — can run in parallel with 1–2; the new
   `GoogleService-Info.plist` goes to EAS before the first 1.7.0 build.
5. App Store privacy labels and description, production build 1.7.0, submit (manual release, so the release and the
   campaign start can be on the same day).
6. Campaign built and reviewed by Google with the start date set; launch day as §7.5.

## 9. Left to the builder

- The exact RNFB/SPM switch for the build without the AdSupport framework, and how to keep the module off Android.
- Screen layout of `/messung` within the existing design system (tokens, components, art).
- Final German and English wording within the meaning above.
- The final App Store privacy-label list (checked against Firebase's guidance).
- Which assets win, from the asset report.

## 10. Notes and risks

- With 8 €/day and only consenting users measured, Google's learning phase will be slow; first numbers after about
  a week.
- If App Review asks about tracking: no IDFA, no ATT, analytics only after in-app consent, data not linked to the
  user.
- The Google Ads „Confirm it's you“ step on the second account (deadline 2026-12-30) is unrelated and stays open.
