# iOS Google Ads campaign with opt-in install measurement — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** iOS 1.7.0 reports installs to Google Analytics for Firebase only after the user agrees, so an 8 €/day
Google Ads app campaign for iPhones can optimise for installs; texts, labels and docs stay true.

**Architecture:** One small app module (`src/lib/ad-measurement.ts`) owns the choice (a file in the app's own
storage) and every Firebase Analytics call; a public screen `/messung` asks once per fresh install on iOS and is
reachable later from the welcome slides, the sign-in screen and Konto → Daten. Firebase Analytics is linked on
iOS only, starts with collection off and all consent denied, and never receives custom data. Google-side work
(Firebase Analytics, Ads link, campaign) follows the app release.

**Tech Stack:** Expo SDK 58, React Native 0.88, Expo Router, `@react-native-firebase/*` 27.1.1 (SPM), Jest
(`jest-expo`), Vitest (API), Next.js i18n package, Google Ads / Firebase consoles in Chrome.

**Spec:** `docs/superpowers/specs/2026-12-19-ios-google-ads-design.md`

## Global Constraints

- iOS only: Android links no analytics module and shows no consent UI (`Platform.OS === 'ios'`).
- Nothing reaches Google before „Zustimmen“; after „Ablehnen“ nothing reaches Google.
- Never call `setUserId`, `setUserProperty`, `logEvent` (exception: parameterless `ad_consent`, only if
  `CONSENT_EVENT_FALLBACK` is `true`).
- Consent call on „Zustimmen“: `analytics_storage`, `ad_storage`, `ad_user_data` granted;
  `ad_personalization` denied.
- No IDFA: no AdSupport framework in the binary, no ATT prompt; `google_analytics_adid_collection_enabled`,
  `analytics_idfv_collection_enabled`, `google_analytics_automatic_screen_reporting_enabled`,
  `analytics_auto_collection_enabled` all `false`; all `analytics_default_allow_*` `false`;
  `google_analytics_registration_with_ad_network_enabled` `true`.
- `SKAdNetworkItems` contains `cstr6suwn9.skadnetwork`.
- Buttons „Zustimmen“ and „Ablehnen“: same component, same size, same weight; no pre-selection.
- All UI text through i18n, German first, English twin, „Sie“; WCAG rules of `AGENTS.md` §8 (24 px targets).
- `version` in `apps/mobile/app.config.ts` stays `1.6.0` until iOS 1.6.0 is released (`docs/handover.md` §49).
- New funnel steps `measure_yes`, `measure_no` reach production before 1.7.0 goes live.
- Commit and push to `main` after every task that builds; keep `docs/handover.md` current with every commit
  (`CLAUDE.md` standing instructions).

## Review Focus

1. The user closes the app on `/messung` without choosing → next launch asks again, nothing was sent (Task 3).
2. A build without the native analytics module (Expo Go, 1.6.0 test builds getting `preview` updates) → no
   consent screen, no links, no crash (Task 2, Task 3).
3. Offline while choosing → the choice is stored and applied; the funnel count is retried later (Task 2).
4. „Zustimmen“ first, „Ablehnen“ later from Konto → collection off, consent denied, analytics data reset, and it
   stays off after a restart (Task 2, Task 4).
5. Android → no screen, no links, no Konto row, `setAdChoice` never touches Firebase (Task 2, Task 3, Task 4).

---

### Task 1: Funnel steps `measure_yes` / `measure_no`

**Files:**
- Modify: `packages/shared/src/funnel.ts`
- Modify: `packages/i18n/src/messages/de.ts`, `packages/i18n/src/messages/en.ts` (ops labels next to
  `funnel_welcome_1`)
- Test: `apps/api/src/funnel/funnel.test.ts`

**Interfaces:**
- Produces: `FunnelStep` includes `'measure_yes' | 'measure_no'` (used by Task 2 through `track()`).

- [ ] **Step 1: Write the failing test** in `funnel.test.ts`: `POST /v1/app/funnel` with
  `{ step: 'measure_yes', platform: 'ios', appVersion: '1.7.0' }` answers 2xx and the day's count for
  `measure_yes` / `ios` / `1.7.0` is 1; same for `measure_no`.
- [ ] **Step 2: Run** `cd apps/api && npx vitest run src/funnel` — expected FAIL (unknown step rejected).
- [ ] **Step 3: Implement**: append `'measure_yes', 'measure_no'` to `FUNNEL_STEPS`; ops labels
  `funnel_measure_yes: 'Werbemessung: Zustimmen'`, `funnel_measure_no: 'Werbemessung: Ablehnen'` (en:
  `'Ad measurement: agreed'`, `'Ad measurement: declined'`).
- [ ] **Step 4: Run** `cd apps/api && npx vitest run src/funnel src/ops` and `npm -w packages/i18n test` —
  expected PASS (parity included).
- [ ] **Step 5: Commit** `feat(funnel): anonymous counts for the ad-measurement choice`, push.

### Task 2: The ad-measurement module

**Files:**
- Create: `apps/mobile/src/lib/ad-measurement.ts`
- Test: `apps/mobile/src/lib/ad-measurement.test.ts`

**Interfaces:**
- Consumes: `track(step: FunnelStep)` from `src/lib/funnel.ts`; `HAS_FIREBASE` from `src/lib/config.ts`.
- Produces:
  - `type AdChoice = 'granted' | 'denied'`
  - `HAS_ANALYTICS: boolean` — `Platform.OS === 'ios' && HAS_FIREBASE &&` the RNFB analytics TurboModule is
    registered (same `TurboModuleRegistry.get` pattern as `nativeFirebase()` in `config.ts`; the module name is
    read from the installed package in Task 5 and filled in then; until then `false`).
  - `getAdChoice(): Promise<AdChoice | undefined>` — reads `new File(Paths.document, 'ad-measurement.json')`
    (`expo-file-system`, like `vehicle-photo.ts`), caches in memory.
  - `peekAdChoice(): AdChoice | undefined | null` — `null` until `getAdChoice()` resolved once in this run.
  - `setAdChoice(choice: AdChoice): Promise<void>` — writes the file first, then (only if `HAS_ANALYTICS`)
    the Firebase calls of the Global Constraints (granted: `setConsent` then `setAnalyticsCollectionEnabled(true)`,
    then `logEvent('ad_consent')` only if `CONSENT_EVENT_FALLBACK`; denied: `setAnalyticsCollectionEnabled(false)`,
    all consent denied, `resetAnalyticsData()`), then, only when `HAS_ANALYTICS`,
    `track('measure_yes' | 'measure_no')`. Never throws.
  - `shouldAskAdMeasurement(s: { hasAnalytics: boolean; choice: AdChoice | undefined | null; signedIn: boolean;
    onboarded: boolean }): boolean` — true only when `hasAnalytics && choice === undefined && !signedIn &&
    !onboarded` (existing users are signed in or onboarded and are not asked; spec §5.2).
  - `CONSENT_EVENT_FALLBACK = false` (exported const; flipped only if Task 9's `first_open` check fails).
- Firebase is loaded lazily with `require('@react-native-firebase/analytics')` inside a try, like `fcmToken()`
  in `push.ts`, using the modular API (`getAnalytics()`, `setConsent`, `setAnalyticsCollectionEnabled`,
  `resetAnalyticsData`, `logEvent`).

- [ ] **Step 1: Write the failing tests** (`jest.mock('@react-native-firebase/analytics', …)` with jest.fn for
  each function; `jest.mock('expo-file-system', …)` with an in-memory `File`; funnel `track` mocked):
  - `granted on iOS sets consent then enables collection` — `setConsent` called with
    `{ analytics_storage: true, ad_storage: true, ad_user_data: true, ad_personalization: false }` before
    `setAnalyticsCollectionEnabled(analytics, true)`; `logEvent` not called; `track('measure_yes')`.
  - `denied disables, denies and resets` — `setAnalyticsCollectionEnabled(…, false)`, `setConsent` all false,
    `resetAnalyticsData` called, `track('measure_no')`.
  - `choice survives a restart` — after `setAdChoice('denied')` and a module reset, `getAdChoice()` is
    `'denied'`.
  - `no native module: stores the choice, never touches Firebase, never throws` (Review Focus 2, 5).
  - `offline: setAdChoice resolves although track fails` (Review Focus 3).
  - `shouldAskAdMeasurement` table: asks only for `{true, undefined, false, false}`; not for `null` (not loaded
    yet), not for a stored choice, not when signed in, not when onboarded, not without analytics.
  - `source guard`: reads every `.ts`/`.tsx` under `apps/mobile/src` and fails on `setUserId(`,
    `setUserProperty(`, or any `logEvent(` other than `logEvent(analytics, 'ad_consent')` in
    `ad-measurement.ts`.
- [ ] **Step 2: Run** `npm --prefix apps/mobile test -- ad-measurement` — expected FAIL (module missing).
- [ ] **Step 3: Implement** `src/lib/ad-measurement.ts` with the interface above.
- [ ] **Step 4: Run** `npm --prefix apps/mobile test -- ad-measurement` and `npm --prefix apps/mobile run
  typecheck` — expected PASS (typecheck needs the package from Task 5; until then type the lazy require
  locally with a minimal interface).
- [ ] **Step 5: Commit** `feat(app): ad-measurement choice module (iOS, opt-in)`, push.

### Task 3: Consent screen `/messung` and the first-launch gate

**Files:**
- Create: `apps/mobile/src/app/messung.tsx`
- Modify: `apps/mobile/src/app/_layout.tsx` (`PUBLIC`, `gateTarget`, `Gate`, `Stack.Screen`)
- Modify: `apps/mobile/src/app/willkommen.tsx`, `apps/mobile/src/app/anmelden.tsx` (link)
- Modify: `apps/mobile/src/lib/i18n.ts` (de + en)
- Test: `apps/mobile/src/__tests__/ad-measurement-screen.test.tsx`, gate cases in
  `apps/mobile/src/__tests__/redesign.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`HAS_ANALYTICS`, `getAdChoice`, `peekAdChoice`, `setAdChoice`, `shouldAskAdMeasurement`).
- Produces: route `/messung` with optional param `from: 'settings'` (used by Task 4).

- [ ] **Step 1: Write the failing tests**:
  - gate: `gateTarget({ signedIn: false, first: 'willkommen', onboarded: false, askMeasure: true, … })` returns
    `'/messung'`; with `first: 'messung'` returns `null`; with `askMeasure: false` keeps today's results (all
    existing gate tests unchanged); signed-in users never get `/messung`.
  - screen: renders title „Dürfen wir unsere Werbung messen?“, both buttons „Zustimmen“ and „Ablehnen“ with the
    same component and style; pressing „Zustimmen“ calls `setAdChoice('granted')` and replaces to
    `/willkommen`; pressing „Ablehnen“ calls `setAdChoice('denied')`; with `from=settings` it goes back instead;
    the privacy link opens `${WEBSITE_URL}/datenschutz#werbemessung`.
  - links: „Datenschutz-Einstellungen“ shows on the welcome slides and the sign-in screen only when
    `HAS_ANALYTICS` (absent on Android, Review Focus 5) and pushes `/messung`.
  - abandon: with no stored choice the gate sends a fresh launch to `/messung` again (Review Focus 1).
- [ ] **Step 2: Run** `npm --prefix apps/mobile test -- ad-measurement-screen redesign` — expected FAIL.
- [ ] **Step 3: Implement**: `gateTarget` gets `askMeasure: boolean` (checked first in the `!signedIn` branch,
  `messung` added to `PUBLIC`); `Gate` loads `getAdChoice()` next to the `onboarded` flag and passes
  `shouldAskAdMeasurement(…)`; screen built from existing `Button`, `Title`, `P` and theme tokens, bottom inset
  respected. Exact copy (de; en twin):
  - `measureTitle`: „Dürfen wir unsere Werbung messen?“
  - `measureText`: „Wir möchten sehen, ob unsere Anzeigen bei Google funktionieren. Wenn Sie zustimmen, meldet die
    App Google Analytics für Firebase, dass sie installiert und geöffnet wurde – ohne Ihren Namen, Ihre
    E-Mail-Adresse, Ihr Kennzeichen oder eine Werbe-ID. Sie können Ihre Wahl jederzeit in der App ändern: unter
    „Datenschutz-Einstellungen“ oder, wenn Sie angemeldet sind, unter Konto → Daten.“
  - `measureYes`: „Zustimmen“, `measureNo`: „Ablehnen“, `measurePrivacy`: „Mehr in der Datenschutzerklärung“,
    `measureLink`: „Datenschutz-Einstellungen“, `measureNow`: „Ihre Wahl: {state, select, granted {zugestimmt}
    denied {abgelehnt} other {noch nicht gewählt}}“ (shown on the screen when reached from a link or Konto).
- [ ] **Step 4: Run** the tests of Step 2, `npm --prefix apps/mobile run typecheck`, `npm --prefix apps/mobile
  test` (whole suite) — expected PASS.
- [ ] **Step 5: Commit** `feat(app): consent screen /messung on the first iOS launch`, push.

### Task 4: Konto → Daten row

**Files:**
- Modify: `apps/mobile/src/app/daten.tsx`, `apps/mobile/src/lib/i18n.ts`
- Test: `apps/mobile/src/__tests__/ad-measurement-screen.test.tsx`

**Interfaces:**
- Consumes: `/messung?from=settings` (Task 3), `getAdChoice`, `HAS_ANALYTICS` (Task 2).

- [ ] **Step 1: Write the failing tests**: with `HAS_ANALYTICS` the data screen shows a section „Werbemessung
  (Google)“ with the current state (`measureNow`) and a button „Ändern“ that pushes
  `{ pathname: '/messung', params: { from: 'settings' } }`; without it the section is absent; after
  „Zustimmen“ then „Ablehnen“ through the screen, `setAdChoice` was last called with `'denied'` and a new run
  reads `'denied'` (Review Focus 4).
- [ ] **Step 2: Run** `npm --prefix apps/mobile test -- ad-measurement-screen` — expected FAIL.
- [ ] **Step 3: Implement** the section (texts `measureSettingsTitle`: „Werbemessung (Google)“,
  `measureChange`: „Ändern“; en twins). One screen handles every change, so the spec's „switch“ is this row plus
  `/messung` (same effect, one code path).
- [ ] **Step 4: Run** the whole mobile suite and typecheck — expected PASS.
- [ ] **Step 5: Commit** `feat(app): change the ad-measurement choice under Konto → Daten`, push.

### Task 5: Native configuration (analytics on iOS only, no IDFA, SKAdNetwork)

**Files:**
- Modify: `apps/mobile/package.json` (+ lockfile) via `npx expo install @react-native-firebase/analytics`
  (must resolve 27.1.1, same as `app`/`messaging`)
- Modify: `apps/mobile/app.config.ts` (plugin list next to `messaging`, gated by `hasFirebase`;
  `ios.infoPlist.SKAdNetworkItems: [{ SKAdNetworkIdentifier: 'cstr6suwn9.skadnetwork' }]`; header comment
  „No analytics or advertising SDKs“ replaced by the new truth)
- Modify: `apps/mobile/firebase.json` (keys of the Global Constraints in the `react-native` block)
- Create: `apps/mobile/react-native.config.js` (`dependencies['@react-native-firebase/analytics'].platforms.android
  = null`)
- Modify: `apps/mobile/src/lib/ad-measurement.ts` (real TurboModule name for `HAS_ANALYTICS`)

**Interfaces:**
- Produces: a binary where `HAS_ANALYTICS` is true on iOS builds with Firebase files.

- [ ] **Step 1: Install** the package; read its README/`firebase_spm.rb`/podspec in `node_modules` to find the
  supported „without Ad ID“ switch for the SPM setup and apply it through config (no hand-edited `ios/`).
- [ ] **Step 2: Verify config**: `cd apps/mobile && npx expo config --type introspect --json` shows
  `SKAdNetworkItems` with `cstr6suwn9.skadnetwork`, the analytics plugin, and Android has no analytics
  autolinking (`npx expo-modules-autolinking` / `npx react-native config` lists the package for iOS only).
- [ ] **Step 3: Verify iOS build locally** (prebuild into a scratch copy or `npx expo run:ios` against the
  test server): the build succeeds; the generated `Info.plist` has `FIREBASE_ANALYTICS_COLLECTION_ENABLED = NO`,
  `GOOGLE_ANALYTICS_ADID_COLLECTION_ENABLED = NO`, the four `GOOGLE_ANALYTICS_DEFAULT_ALLOW_* = NO`;
  `otool -L` on the app binary and its frameworks lists no `AdSupport`.
- [ ] **Step 4: Run** mobile tests, typecheck, `npx expo-doctor` — expected PASS / no new warnings.
- [ ] **Step 5: Commit** `feat(app): Firebase Analytics on iOS only, no IDFA, SKAdNetwork for Google`, push.
  Note: `version` stays 1.6.0 here.

### Task 6: Privacy policy and website claims

**Files:**
- Modify: `packages/shared/src/legal-content.ts` (de + en `datenschutz`)
- Modify: `packages/i18n/src/messages/de.ts` (`trust`, `facts2`), `packages/i18n/src/messages/en.ts`
- Test: existing shared/i18n tests; `e2e` only if a spec asserts the old claim text

**Interfaces:**
- Produces: anchor `#werbemessung` on `/datenschutz` (linked from Task 3).

- [ ] **Step 1: Write the failing test** in `packages/shared/src/shared.test.ts`: the German and English
  privacy documents contain a section with id `werbemessung` naming „Google Analytics für Firebase“ /
  „Google Analytics for Firebase“, „Art. 6 Abs. 1 lit. a DSGVO“ and „§ 25 Abs. 1 TDDDG“, and the recipients
  list names Google Ireland Limited.
- [ ] **Step 2: Run** `npm -w packages/shared test` — expected FAIL.
- [ ] **Step 3: Implement** the paragraph with the content of spec §6 (what is sent, purpose, legal basis,
  2 months retention, USA transfer under DPF + SCC, withdrawal in the app, marked `// TODO [LEGAL REVIEW]`), the
  recipient entry, and the claims: de `trust` „Server in Deutschland · Keine Werbung · Kein Tracking ohne Ihre
  Einwilligung“, `facts2` „Keine Werbung. Analyse nur mit Ihrer Einwilligung.“; en „Servers in Germany · No ads
  · No tracking without your consent“, „No ads. Analytics only with your consent.“
- [ ] **Step 4: Run** `npm test` for `packages/shared`, `packages/i18n`, `apps/web` (lint + typecheck) —
  expected PASS; `grep -rn "keine Analyse-Tools\|no analytics tools" apps packages --exclude-dir=node_modules`
  finds nothing.
- [ ] **Step 5: Commit** `docs(legal): opt-in ad measurement in the iOS app`, push; deploy to the test server
  (`infra/single/deploy.sh`), check `https://test.park-shield.de/datenschutz#werbemessung`.

### Task 7: Project docs

**Files:**
- Modify: `docs/store-listing.md` (App Store description line „kein Tracking“ → „kein Tracking ohne Ihre
  Einwilligung“; privacy-label section: new types for 1.7.0, per Firebase's App Store guidance)
- Modify: `LEGAL_REVIEW.md` (new §20 „Opt-in ad measurement in the iOS app (2026-12-19)“: setup, owner's report
  of the lawyer's prior approval, open: final consent text and policy paragraph)
- Modify: `docs/handover.md` (new §85 with the progress so far and the remaining steps), `docs/status.md`
  (last-updated line), `AGENTS.md` §7 app paragraph („No analytics“ → opt-in analytics on iOS)

- [ ] **Step 1: Write** the sections; the privacy-label list is checked against
  `https://firebase.google.com/docs/ios/app-store-data-collection` and states „not linked“, „not used for
  tracking“, purposes Analytics + Developer's Advertising or Marketing.
- [ ] **Step 2: Verify** `npm run format:check` — expected PASS.
- [ ] **Step 3: Commit** `docs: opt-in ad measurement (handover §85, legal review §20, store listing)`, push.

### Task 8: Firebase Analytics and the Google Ads link (consoles)

No code. Every step in the owner's Chrome; owner-only steps marked.

- [ ] **Step 1:** Firebase console (`/u/9/`, project `parkshield-f4861`) → Project settings → Integrations →
  Google Analytics → Enable → new property „ParkShield App“, Germany, EUR, Europe/Berlin. Expected: the iOS app
  shows Analytics enabled.
- [ ] **Step 2:** GA4 property settings: data retention 2 months; Google signals off; granular location and
  device data off; data sharing settings off except what the Ads link requires. Screenshot for the handover.
- [ ] **Step 3:** Download the new `GoogleService-Info.plist` for `de.parkshield.app`; replace the EAS secret
  file the build reads (`GOOGLE_SERVICE_PLIST`, `scripts/check-firebase.mjs`) and the local copy in
  `apps/mobile/firebase/` (git-ignored). Expected: `IS_ANALYTICS_ENABLED` true in the new file.
- [ ] **Step 4 (owner):** give one Google account admin rights on both sides (Google Ads → Admin → Access and
  security → invite the Firebase account as Admin, or the reverse).
- [ ] **Step 5:** Firebase → Integrations → Google Ads → link the Ads account; Google Ads → Goals → Conversions →
  import Firebase `first_open` for iOS as Primary („App installs“). Expected: conversion listed, status „No recent
  conversions“.

### Task 9: iOS 1.7.0 build, checks, submission

- [ ] **Step 1:** After iOS 1.6.0 is released: tag `app-v1.6.0`, `version: '1.7.0'` in `app.config.ts`, commit
  `chore(app): open 1.7.0`, push (`docs/handover.md` §49).
- [ ] **Step 2:** Production server tag with Tasks 1 and 6 (`infra/single/README.md` „Production“); check
  `POST /v1/app/funnel` accepts `measure_yes` and `/datenschutz#werbemessung` is live.
- [ ] **Step 3:** TestFlight build against the test server:
  `cd apps/mobile && npx eas-cli build --platform ios --profile testflight`.
- [ ] **Step 4: Checks on a real iPhone** (fresh install): (a) before choosing, a proxy or the Firebase debug
  log shows no request to `app-measurement.com` / `firebase` analytics hosts; (b) after „Zustimmen“, `first_open`
  appears in Firebase DebugView or Realtime within minutes; (c) after „Ablehnen“ on another fresh install,
  nothing is sent; (d) no ATT prompt; (e) App Store Connect's upload shows no new warning. If (b) fails: set
  `CONSENT_EVENT_FALLBACK = true`, rebuild, confirm `ad_consent` arrives, and plan Task 10 with that event.
- [ ] **Step 5:** App Store Connect: privacy labels per Task 7 published; 1.7.0 description and „What's New“
  („Neu: Sie entscheiden, ob wir unsere Werbung messen dürfen.“); production build
  `npx eas-cli build -p ios --profile production --auto-submit-with-profile=testflight`, attach, submit with
  **manual release**; review notes: no IDFA, no ATT, analytics only after in-app consent.

### Task 10: Campaign and launch

- [ ] **Step 1: Evidence:** Google Ads (`authuser=2`) → paused „DE – Android – Installationen“ → Assets: export
  the performance label per video, image and text; note the YouTube views of the unlisted videos. Pick: every
  „Best“/„Good“ asset, drop „Low“, at least one 16:9, 9:16 and 1:1 video.
- [ ] **Step 2: Images:** re-render 1.91:1, 1:1 and 4:5 ad images from the iPhone screenshots in
  `.local/marketing/app-store-2026-12/` (`scripts/ad-assets.mjs` as the starting point).
- [ ] **Step 3: Texts:** 5 headlines (≤ 30 characters) and 5 descriptions (≤ 90 characters), „Sie“, for iPhone
  users; check lengths with a one-line script before entering them.
- [ ] **Step 4: Campaign** „DE – iOS – Installationen“: app campaign, app installs, iOS, app id `6838108115`,
  Germany (presence), German, 8 €/day, install volume without target, conversion = iOS `first_open` (or
  `ad_consent`, Task 9), audience signal „Autofahrer DE – Parken & Falschparker“, start date = planned release
  day. Expected: ad strength „Good“ or better, status Pending / Under review.
- [ ] **Step 5: Launch day:** owner presses „Release“ for 1.7.0; a test install from the App Store shows the
  conversion after „Zustimmen“; campaign starts; Apple Ads „DE – Suche – Allgemein“ → Pause; handover §85 and
  `docs/status.md` updated, commit and push. Reminder for day 7: installs, cost per install, consent rate
  (`measure_yes` / `measure_no` on the ops dashboard).
