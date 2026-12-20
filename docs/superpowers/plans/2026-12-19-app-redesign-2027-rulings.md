# App redesign 2027 — controller rulings and deferred minors

From the subagent-driven run of `docs/superpowers/plans/2026-12-19-app-redesign-2027.md` (2026-12-19/20). Every decision the controller took on the owner's behalf, with what it costs if wrong, and every minor finding left for later.

## Rulings

- ## Rulings
- Ruling: T7's lifetime test is `src/components/lifetime-offer.test.tsx` — plan path typo — cost if wrong: none.
- Ruling: T9 Step 1 (unbranded hero car from Gemini) is done by the controller before dispatching T9; implementer gets the file — subagents have no access to the owner's browser — cost: a delay before T9.
- Ruling: handover §86 is updated by the controller per phase, not inside each implementer diff — keeps task diffs focused — cost: handover lags a task behind.
- Ruling: implementers commit only; controller pushes after a clean review — push needs network permission — cost: none.
- Ruling: per-phase EAS Updates dropped; everything ships in 1.7.0 (owner 2026-12-19, plan/spec updated in 3ccc4c1).
- Task 1: Ruling: userInterfaceStyle 'automatic' (app.config.ts) stays with Task 18 — plan-owned — cost: none, ships in same 1.7.0 build
- Task 2: review 1 — spec ✅ except push/handover (Ruling: controller-owned, see pre-flight rulings); Important: vacuous wrap test, unused Platform import → fix round 1 sent
- Pay-first: owner accepted all five §12 recommendations (2026-12-20). Ruling: pay-first plan executes after redesign Task 18 (shares tarif.tsx/_layout.tsx with Tasks 7/11; the „Konto sichern“ screen is then built in the new look) — cost: pay-first lands later in the 1.7.0 cycle
- Task 6: dispatched (BASE 1eaa233, sonnet). Ruling: /registrieren keeps e-mail-first copy, takes only the layout of frame 2.2 (its „Konto sichern“ copy belongs to pay-first) — cost: none
- Task 6: Ruling: consent buttons stacked full width (§85-approved shape) — cost: differs from frame 1.0a row layout
- Task 6: Ruling: skip the Messung frame's consent bullets and „Nur einmal“ chip (consent screen copy stays as approved, legal) — cost: frame not matched 1:1
- Task 7: Ruling: paywall shows only the 4 benefits; PlanFeatures hidden via optional CheckoutForm prop (Abo keeps it); paywallIntro line removed (marketing, not legal) — cost: none
- Task 7: Ruling: paywallTitle → „Schützen Sie Ihr Auto.“ (hl „Ihr Auto.“) per spec §6 — owner OK list
- Task 8: Ruling: one shared 3-step sign-up sequence (e-mail 1, paywall 2, notifications 3; erfolg no count) in one constant — cost: differs from canvas numbers, which contradict themselves. NOTE for pay-first execution: renumber there (spec §6.1 says tarif 1/2, konto-sichern 2/2) using the same shared constant.
- Task 8: Ruling: „Ohne SMS weiter“ stays above the form (device test 2026-12-18, handover §82); consent text, +49 box, „SMS aktivieren“ skipped (near-legal / behaviour)
- Task 11: Ruling: yellow square pops second as in frame 1.0 (the owner reviewed the animated canvas), not „last“ as spec §4.5 text says; shield visible from the first frame (seamless with Task 18 navy splash) — cost: tiny visual difference from spec text
- Task 13: Ruling: price via same source as paywall + planPriceLine „{price} pro Jahr, inkl. 19 % MwSt.“, no fallback; „inkl. Aufkleber mit Versand“ holds for Lifetime (same plan paid once, AGENTS §1) — cost: none
- Task 14: Ruling: keep a light 4 s poll on the test screen (no rate limit on GET /v1/vehicles/:id, bounded, stops on success/window end/unmount/blur) — helps when push is off — cost: extra reads
- Task 15: Ruling: segment „Alle“ + user-triggered „Ältere laden“ via existing before= param (no auto paging); fold renamed to what it adds — cost: one extra GET only on tap
- Task 15: Ruling: row chip „Offen“ like the detail (frames 4.3/4.5); „Gesehen/Eskaliert“ in subline + a11y label
- Task 18: Ruling: accept new dependency expo-splash-screen ~58.0.14 (official Expo; config plugin for the native splash; there was no splash config) — the global 'no new native module' rule protected EAS-Update compatibility, but Task 18 is a native change shipping only in the new 1.7.0 build (owner decision); no data flow — cost: build 20 (TestFlight) lacks it; JS does not import it directly
- Ruling (final): revert the cancel screen to the approved layout and wording (restyle only): drop the new „Ihr Schutz läuft bis …“ card and „Abo behalten“; both go to the lawyer list as proposals — spec §6 says cancel flow is lawyer-only — cost: frame 6.7 not matched
- Ruling (final): Konto chip uses plan wording (active + renews / ends on / Lifetime), never „Geschützt“ — Start alone judges protection — cost: frame wording differs
- Ruling (final): help article path worded to fit 1.6.0 and 1.7.0 (both row names) so the web deploy can go out before the store release — cost: slightly longer sentence
- Ruling (final): paywall hides PlanFeatures (Task 7) → add to lawyer list (content of the § 312j page changed)
- Ruling (final): ~50 hard-coded colours outside tokens can wait (contrast reviewed per task); app-switcher snapshot cover is pre-existing (no fix in 1.7.0)
- Parked: Start shows no status card when only the optional channel step is hidden („Ausblenden“) — Ruling: real but not load-bearing; fix in the release screen-test round (treat a hidden optional step as done for the quiet card) — cost: owner with SMS step hidden sees only the chip

## Parked

- Parked: Start shows no status card when only the optional channel step is hidden („Ausblenden“) — Ruling: real but not load-bearing; fix in the release screen-test round (treat a hidden optional step as done for the quiet card) — cost: owner with SMS step hidden sees only the chip
- Parked: quoted() lives in components/open-alert-card.tsx (cosmetic file name)
- Parked: docs/store-listing.md:187 Play Data safety names the 1.7.0 path only — fine once 1.7.0 is live

## Deferred minors

- Task 1: minor (deferred): blend() does not validate 'over' is #rrggbb (NaN output on 3-digit hex)
- Task 1: minor (deferred): light theme carries app-only tokens (brief-mandated)
- Task 2: minor (deferred): Chip test relies on parent nesting depth (ui.test.tsx ~129)
- Task 2: minor (deferred): Title double typeof check could be simplified
- Task 3: minor (deferred): track/segment fills rgba(255,255,255,0.1/0.12) and TILE colours hardcoded, iconTone colours untested
- Task 3: minor (deferred): StepProgress stepsRow minHeight 44 even without onBack (taller row on sign-up screens) — check in Task 6-8 screen rebuilds
- Task 3: minor (deferred): ListRow value has no numberOfLines/flexShrink (long e-mail squeezes title) — check in Task 17
- Task 3: minor (deferred): red iconTone also recolours the title (implicit coupling); back arrow = flipped arrowRight
- Task 4: minor (deferred): tab-bar raw colours not tokens; elevation 12 on translucent bg (Android shadow); Screen imports tab-bar.tsx only for a constant; alerts.tsx import reorder
- Task 4: minor (deferred): uneven gap (16 vs 38); source-text regex checks brittle to renames
- Task 5: minor (deferred): CoachButton duplicates Button (colour #1d4ed8 mandated); inactive dot #cbd5e1 no contrast check; "no ring" test queries ids that never existed
- Task 6: minor (deferred): app-sperre icon tile colours hardcoded; duplicate style-equality assert in ad-measurement test; code-input radius 14 magic number
- Task 7: minor (deferred): headerRight toBeDefined assertion cannot fail
- Task 7: minor (deferred): tarif.tsx unused `P` import (eslint); sticker require() — mobile eslint is not in CI (59 pre-existing errors); final wave: eslint clean on files this plan touched
- Task 8: minor (deferred): bell/arrow icons in buttons (frames); notification preview colours hardcoded
- Task 8: minor (deferred): alertsSetupStep key hardcodes „von 3“ (pinned by test); spyOn not restored
- Task 9: minor (deferred → carry to Task 13): sample-decal.png (600) and sticker-80x80.png (900) are the same render (~117 KB duplicate); square shape now — check no-plan card/„MUSTER“ overlay
- Task 10: minor (deferred): sign-up from slide 1 needs two „Weiter“ taps (frame 1.1 has „Anmelden“ top, no skip); photo height jumps after onLayout; OnboardingArt unused (Task 17); demo button label now demoTry
- Task 10: minor (deferred): footer ScrollView has no scroll cue at largest font (secondary buttons below fold on SE); layout test doesn't assert 0.55 cap / marginTop; eyebrow ≈80% bg worst case (8 pt paddingBottom not in formula) — check on simulator
- Task 11: minor (FIX IN FINAL WAVE, before build): accessibilityViewIsModal on inner Pressable has no effect → move to outer view (intro.tsx:400-405); tagline overlaps progress line at 320×568 / 360×640@1.3 (intro.tsx:446,459); logo blinks off pending→off before ready (_layout.tsx:308)
- Task 11: minor (deferred): Reduce Motion never paints final frame (cover → app); Promise.all waits all facts (≤150 ms extra cover on Android notification start); SWEEP_LIGHT/TRACK colours not tokens; no intro in dev-client builds (QA in TestFlight); late url/background events untested
- Task 12: minor (deferred): BRB tile hidden in demo (fixture decision vs frame 7.1 — owner); „getestet vor 2 Tagen“ subline not built; „Aufkleber testen“ tile lands on vehicle screen not test (Task 14); IconTile duplication + tints; dead keys homeProtectedTitle/homeAlmostTitle/homeAllQuiet/homeDecalTitle/homeViewTest; hero flash bundled→owner photo
- Task 12: minor (deferred): „Alles ruhig“ can flash before vehicles load (showCard with vehicles undefined); greeting may leave strong scrim at largest text; unused keys homeNoCarTitle/homeNoCarText/welcomeCta* on Start
- Task 13: minor (deferred): MUSTER overlay 14 pt on 80 pt sticker
- Task 13: minor (final wave candidate): NoPlanStart uses appPlanPrice() not usePlanPrice() (store-localized string on store builds); same value in DE today
- Task 14: minor (deferred): NFC hint copy „bis sich die Seite öffnet“ (iPhone shows a banner to tap) — owner copy review
- Task 14: minor (deferred): NewCarScreen Loading has no own timeout (depends on API client timeout); /push-erlauben modal may push over claim screen after back()
- Task 15: minor (deferred): alertsNow key unused; chat mixes „Finder“/„Absender“ (owner copy list)
- Task 15: minor (FINAL WAVE candidate): photo viewer closes on 'background' only, not 'inactive' (iOS app-switcher snapshot may capture the photo)
- Task 15: minor (FINAL WAVE candidate): store openAlertCount (Start) still counts resolved as open, Warnungen isOpen excludes them — two meanings of „offen“
- Task 15: minor (deferred): loadMore vs stale refetch race; duplicates within older pages; viewer fade-out lost; photo reappears after unlock
- Task 18: minor (deferred): app-config test doesn't assert splash-shield.png exists

## Release checks

- Release check: real title wrapping at 320 pt / largest text size on simulators (Review Focus 1)
- Task 4: ⚠️ absolute custom tabBar under expo-router Tabs: taps + scene size on Android → Release check on Android emulator (controller); react-navigation renders the custom bar inside the full-size BottomTabView container, so in-bounds — low risk
- Release check: welcome photo-shrink thresholds (height ≥ 700 pt, font scale ≤ 1.3) at 320 pt + large text
- Release check: dismissAll + replace('/') after set-up; claim screen reload on return
- TODO at release: compile the full changed-keys list from all task reports into handover §86 (the local .superpowers reports are git-ignored)
- RELEASE: web deploy needed for the help-article path change before 1.7.0 submission
