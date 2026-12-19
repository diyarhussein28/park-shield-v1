# App redesign 2027 — design

Date: 2026-12-19. Owner request in chat; mock-up approved for direction. Status: design, not built.

## 1. Intent

About 117 store downloads led to 14 sign-up starts and no real payment (handover §82). The owner compared the app
with a QR-scanner app that sells 9,99 €/week and found ours plain, old-looking and „unprofessional“ (the drawn car on
Start most of all). The design review (handover §86) named the causes: clip-art illustrations, white flat screens
without mood or depth, too much text per screen, a set-up that reads like a to-do list, an admin-panel Start screen and
dated controls. The goal is an app that looks as premium as our ads, store screenshots and website already do, so
that more people who open it trust it, understand it in seconds and subscribe.

**Source of truth for the look:** the Claude Design canvas „ParkShield App – Redesign 2027“ (private artifact of the
owner, link in the chat of 2026-12-19; 41 phone frames in 7 rows). Its sources are committed in
`docs/design/app-redesign-2027/` (one `.dc.html` per frame, `ps.css`, `canvas.json`, the images and a README that maps
the frames' `/_blob/…` images to files): builders read exact spacing, colours and the German copy there. Every screen
in this document refers to a frame by its title („1.1 Willkommen“ …). English follows the same keys (§6).

## 2. Goals, non-goals, anti-goals

Goals
- One consistent premium look on every screen: dark navy, soft blue glow, glass cards, pill buttons, a floating tab
  bar, Plus Jakarta Sans headings with one highlighted word.
- Real imagery instead of drawings: the Gemini photos (car at blue hour, owner walking to the car, headlights left on,
  NFC tap, sticking the sticker, sticker with envelope) and the **real 80 × 80 sticker**.
- Short copy: one headline and at most one or two lines per screen.
- NFC visible wherever the sticker or scanning appears (scan **or** hold the phone to it).
- A short animated intro when the app opens (frame „1.0 Intro beim Öffnen“).
- The demo with the fixed exit bar and the coach card as on row 7.
- The finder's photo shown on the owner's alert screens when photos exist.

Non-goals (separate projects, §9)
- Paying before the e-mail step (the canvas shows it; the build needs its own decision, §9.1).
- Redesigning the website scanner page `/s/[code]` (frame 7.3 is a proposal only, §9.2).
- New features. Every screen maps to something the app already does.

Anti-goals (a build that does these has failed, even if it looks good)
- Dark patterns of any kind: hidden or tiny close buttons, a misleading „Weiter“ that buys, pre-selected consent,
  unequal consent buttons, fake urgency, weekly prices. The paywall keeps „Zahlungspflichtig bestellen“ (§ 312j BGB),
  the ad-measurement consent keeps two equal answers, cancelling keeps „Jetzt kündigen“ (§ 312k BGB).
- Changing a legal text without the lawyer (paywall fine print, consent text, cancel flow, photo notice).
- A free trial (owner decision 2026-12-19, memory `no-free-trial`).
- Any new tracker, SDK or data flow. The redesign is visual.
- Losing accessibility: WCAG 2.2 AA stays a release gate (AGENTS.md §8).
- A shield with a check mark or any other icon used as the logo (AGENTS.md §10).

## 3. Approaches considered

1. **Foundations first, then screens (chosen).** Change the theme tokens and the shared components (`Screen`,
   `Title`, `P`, `Button`, `Card`, `Chip`, `Banner`, list rows, `BrandTabBar`, coach, demo bar) to the new look, so
   every screen changes at once, then rebuild the few screens whose layout really changes (welcome, Start, alert,
   paywall, set-up steps, intro). Small diffs, each phase shippable, nothing half-styled for long.
2. Screen by screen. Each screen rewritten to match its frame. Simple to review per screen, but for weeks the app
   would mix two looks, and the same styles would be repeated in 40 files.
3. A new design-system package shared with the website. Cleanest long-term, but far more work than the problem needs
   and the website already has its own dark look.

## 4. Decisions

### 4.1 Theme
- The app is **always dark** (the canvas has no light variant). `useTheme()` returns the dark theme regardless of the
  system setting; `userInterfaceStyle` becomes `'dark'` and the native splash background navy at the next store build
  (§7). The status bar is light everywhere.
- Colours stay the website's dark roles (`packages/ui/src/theme.css`, checked by `tokens.test.ts`); the canvas' base
  `#070c18` may replace `bg` only if the contrast test still passes, otherwise keep `#0b1220`.
- New app-only tokens for the canvas look, each contrast-checked in `tokens.test.ts`: glass surface
  (`rgba(255,255,255,.055)` on bg) and its border, the blue glow, the primary button blue `#2563eb` with white text
  (5.2:1), the highlight blue `#60a5fa`, the yellow `#facc15` for highlights and the demo bar (`#422006` text).
- Gradients (glow, photo fades) are drawn with `react-native-svg` (already installed), no new native module.

### 4.2 Shared components (look of every screen)
- `Button`: pill, 58 pt high, primary blue with a soft blue shadow; variants `secondary` (glass), `accent` (yellow),
  `danger`, `ghost`/link. Touch targets ≥ 44 pt.
- `Card` and list rows: glass card, 22 pt radius, rows ≥ 60 pt with a 40 pt rounded icon tile, chevron, optional value.
- `Title`: Plus Jakarta Sans 800, tight leading; supports one highlighted word (blue or yellow). Body stays the
  system font (today's rule).
- `Chip`: status chips (ok / warning / info) with an optional live dot.
- `BrandTabBar`: floating rounded bar above the bottom safe area, active tab as a tinted pill, badge in yellow.
  Labels stay on one line at large text sizes (today's rule).
- Step progress: back button, progress line and „1 von 3“ (set-up frames 3.x).
- No blur module: glass surfaces are semi-opaque colours.

### 4.3 Imagery
- The six Gemini photos are in `docs/design/app-redesign-2027/images/` (names in its README); the app bundles the
  ones it uses in `apps/mobile/assets/images/` at ≤ 1050 px wide JPEG.
- **The hero car must be regenerated without a recognisable brand badge** (the current one resembles a real model)
  before any phase that shows it goes to `production`; Claude regenerates it in the owner's Gemini account (owner's
  standing permission 2026-12-19) with the same prompt plus „no brand emblem, unbranded front grille“, and replaces
  `images/hero-car.jpg`. Phases 1–2 (§7) do not show it.
- The real sticker: render `layoutStockSticker({format:'80x80'})` with `renderSvg` to PNG (the way
  `scripts/landing-decals.ts` does) and replace `apps/mobile/assets/sample-decal.png`; also re-render
  `apps/web/public/images/sticker-nfc.svg`, which still shows the design before §73.
- `components/art.tsx` drawings (`CarArt`, `OnboardingArt`, …) are no longer used on the redesigned screens; delete
  what becomes unused.
- Start shows the owner's own car photo when there is one (`car-picture.tsx`, on-device only, unchanged rule) and the
  bundled hero car otherwise.

### 4.4 Screens (canvas frame → route)

| Frame | Route / component | What changes |
| --- | --- | --- |
| 1.0 Intro | new `components/intro.tsx`, shown by `_layout.tsx` before the first route | §4.5 |
| 1.0a Werbemessung | `app/messung.tsx` | new look; text and the two equal buttons unchanged (lawyer-approved) |
| 1.1–1.3 Willkommen | `app/willkommen.tsx` | 5 slides → 3 (photo, one headline, one line); the 4-step slide moves to „2.7“; „Datenschutz-Einstellungen“ link kept |
| 1.4 Anmelden | `app/anmelden.tsx` | new look |
| 2.1 Tarif | `app/tarif.tsx`, `components/subscription.tsx`, `lifetime-offer.tsx` | **today's two buttons stay** (owner decision 2026-12-19): „Zahlungspflichtig bestellen – 19,99 € / Jahr“ and the yellow Lifetime button, same labels, new look; the canvas' radio cards are **not** built. New: headline with the real sticker, four benefit lines, ✕ always visible in the sign-up; coupon field, restore and fine print stay where they are |
| 2.2–2.3 E-Mail, Code | `app/registrieren.tsx`, `components/email-code.tsx`, `code-input.tsx` | new look; order stays e-mail → paywall until §9.1 |
| 2.4 Face ID | `app/app-sperre.tsx` | new look |
| 2.5–2.6 Mitteilungen, SMS | `app/benachrichtigung-einrichten.tsx`, `phone-setup.tsx` | new look, preview of two notifications |
| 2.7 Willkommen | `app/erfolg.tsx` | real logo, the three remaining steps as a timeline |
| 3.1–3.5 Auto, Foto, Aufkleber, Bestellt, Testen | `app/fahrzeug/*`, `sticker-order.tsx`, `order-confirmation.tsx` | step progress, photos, test **by QR or NFC** with a result card |
| 4.1 Start | `app/(tabs)/index.tsx` | photo hero with status chip, **one status card**, two fixed tiles („Bin gleich zurück“, „Aufkleber testen“). The card shows the most important state, in this order: an open alert (yellow, opens it) › „Bin gleich zurück“ active (with time left) › the next set-up step from today's `summary.next` (no car / no sticker / not tested; same targets and funnel steps as today) › „Alles ruhig“ |
| 4.2 Mitteilung | push content unchanged (FCM rule: generic text) | only the in-app preview look |
| 4.3–4.4 Warnung, Chat | `app/alerts/[id].tsx`, `app/chat/[id].tsx`, `open-alert-card.tsx` | **no stock photo on the alert screen** (one photo cannot fit all eight types and must not slow down an urgent alert): a large glowing tile with the type's icon and the title; the finder's own photo as a thumbnail when there is one; reply buttons; escalation line. The canvas' headlights photo on 4.3 is replaced by that tile |
| 4.5 Warnungen | `app/(tabs)/alerts.tsx`, `history-list.tsx` | segmented filter, grouped list |
| 4.6 Bin gleich zurück | `components/be-right-back.tsx` | bottom sheet with duration chips |
| 4.7 Start ohne Tarif | `components/no-plan.tsx` | greyed photo, real sticker preview, one button |
| 5.x Fahrzeuge | `app/(tabs)/fahrzeuge.tsx`, `app/fahrzeug/[id].tsx`, `new-code.tsx`, `drucken/` | real sticker, QR and NFC status chips, grouped actions |
| 6.x Konto | `app/(tabs)/konto.tsx`, `abo.tsx`, `benachrichtigungen.tsx`, `profil.tsx`, `daten.tsx`, `hilfe.tsx`, `kuendigen.tsx` | grouped lists; „Datenschutz-Einstellungen“ with the ad-measurement card |
| 7.x Demo | `components/demo-end.tsx`, `components/coach.tsx`, `lib/demo-mode.ts` | yellow fixed bar with the dark „Demo beenden“ button; light coach card with dots; **no ring or spotlight** (owner rejected yellow frames, handover §83) |

Screens not on the canvas (e.g. `email-aendern`, `nummer-aendern`, `widerrufen`, `zustellung`, `aktivieren`) get the
new look through the shared components only.

### 4.5 Intro animation
- Sequence (≈ 2.5 s, all motion ends before 5 s): blue glow opens, the real shield scales in, the QR squares pop in
  one by one (yellow last with a glow), a light sweep crosses the shield, three NFC rings spread, „ParkShield“ and the
  tagline slide up, a thin progress line fills.
- Built with React Native's `Animated` and `react-native-svg` (no new native module).
- Shown on every cold start while the app loads; never longer than loading takes plus the animation; tapping skips
  it. With „Reduce Motion“ on it shows the final frame without motion.
- **Never in front of an alert:** a cold start from a notification, a deep link (`/app/alerts/…`, `/auth/…`, Stripe's
  return) or the app lock skips the intro, so an alert opens as fast as today.
- The native launch screen must match its first frame (navy, centred shield), so the change from native to JS is
  invisible: splash image and background colour change at the next store build.

### 4.6 Alert photos
- When an alert has photos (`ALERT_PHOTOS_ENABLED`, still off in production until `docs/status.md` §4a), the alert
  screen shows a thumbnail next to the finder's text; tapping opens it large. Nothing changes in how photos are stored,
  shown or deleted (`apps/api/src/alert-media/`).

## 5. Constraints
- All UI text through `packages/i18n` / `src/lib/i18n.ts`, German first, English with the same keys; parity tests.
- `tokens.test.ts` (values and contrast), `ui.test.tsx`, the coach and demo tests, `funnel` step names unchanged.
- Accessibility: contrast AA for every text pair, 44 pt targets, screen-reader labels on icon buttons, reduced
  motion, Dynamic Type up to the app's current limit without clipping.
- Privacy rules unchanged: push payload stays generic, no new third parties, the car photo stays on the device.
- Release rules: `docs/handover.md` §49 (EAS Update channels, runtime versions, store builds).

## 6. Copy
The canvas copy (in the committed `.dc.html` files) is the copy to use; the owner confirms each phase's changed keys
before its `production` update. Texts that are legal or near-legal keep their approved wording unless the
lawyer approves a new one: paywall fine print and button, immediate-start consent, ad-measurement text, photo notice,
cancel flow, renewal sentence. List every changed key in the PR so the owner can send them to the lawyer.

## 7. Shipping
_Changed by the owner on 2026-12-19 (after the first version of this section):_
- **Everything ships in version 1.7.0**: the redesign (all five phases), the native splash and
  `userInterfaceStyle: 'dark'`, the iOS ad-measurement consent already on `main`, and pay before e-mail (own design
  doc). No EAS Update to `production` between phases.
- Order: all tasks on `main` → Claude tests every screen on several device sizes against the test server → a new
  1.7.0 build for TestFlight and Google Play internal testing → the owner tests → production server deploy (pay before
  e-mail needs the API first) → production store builds → store review (handover §49). The iOS Google Ads campaign
  starts with this 1.7.0.
- TestFlight 1.7.0 (20) (test server) stays a test build; the next build number replaces it. An EAS Update to
  `preview` may show the owner a finished phase on build 20 before the new build exists (JS only).
- After the release: the anonymous step counts (`funnel_counts`) are compared week over week to see whether more
  people reach the paywall.

## 8. Left to the builder
Exact spacing values, how to split components, animation curves within the described sequence, image compression,
test structure, the order of screens inside a phase.

## 9. Separate projects (not in this plan)

### 9.1 Pay before the e-mail
Store purchases need a user first today: RevenueCat's `app_user_id` is our user UUID (never anonymous), and
`POST /v1/billing/store/prepare` needs a session to record the immediate-start consent. Options, to be decided with
the owner before a design: (A) a provisional device account without e-mail, e-mail added after payment (schema,
abuse limits, cleanup of abandoned accounts, the contract confirmation mail only after the e-mail, lawyer);
(B) one-tap „Mit Apple/Google anmelden“ before the paywall (no code e-mail, keeps account-first);
(C) keep e-mail first and only make it lighter. Until then the redesigned screens keep today's order.

### 9.2 Scanner page redesign
Frame 7.3 shows a finder page in the new look with photo upload and the demo note. The real page is plain HTML with a
strict size budget (`apps/web/lib/scanner/*`, AGENTS.md §7); a redesign there is its own small project.
