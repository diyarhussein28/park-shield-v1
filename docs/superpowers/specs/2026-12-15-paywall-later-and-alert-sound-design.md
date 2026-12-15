# Paywall „Später“, browsing without a plan, subscribe reminders and our own alert sound

_Design, 2026-12-15. Owner decisions in this conversation; calls made by the agent are marked
**(agent's call)** so the owner can check them._

Two independent parts, built in this order and **shipped together with app 1.4.0 through the stores**
(owner decision 2026-12-15: `main` is already at 1.4.0, so an EAS Update from `main` cannot reach the
1.3.0 store builds; no hotfix branch for Part A):

- **Part A** (JavaScript only): leave the paywall, use the app without a plan, limited subscribe
  reminders.
- **Part B** (native change): our own alert sound.

---

## 1. Intent and why

A new user who signs up reaches the paywall (`/tarif`) as the last sign-up step. It is opened with
`router.replace` from `/app-sperre`, so there is no back button and no way out: the user either pays
or kills the app. People who hesitate at the price are lost. The owner wants them to be able to look
around first, be told clearly what a plan unlocks, and be reminded to subscribe.

Alerts must be recognisable by ear: our push should sound different from WhatsApp, SMS and other apps,
so an owner knows „my car needs me“ without looking at the phone.

## 2. Goals, non-goals, anti-goals

Goals

- „Später“ on the paywall; the user lands on Start in the existing „no plan“ state.
- A browsing mode that shows what ParkShield does without giving anything that works.
- A limited series of subscribe reminders, opt-in, off as soon as the user subscribes.
- One distinctive alert sound for real alerts and the decal test.

Non-goals

- No free tier, no trial, no change to prices or the API's entitlement rules.
- No server-side marketing push, no e-mail reminders.

Anti-goals (a failure even if it works)

- A non-subscriber gets a code or a decal that works. (Already impossible: `vehicles.service.ts`
  `create` and `createCode` call `entitlements.require`, and `scannerDecision` in `legal/rules.ts`
  shows „inactive“ without an active contract. The browsing mode must not weaken this.)
- Reminders that feel like spam: daily forever, without consent, or with the alert sound.
- The alert sound used for anything but alerts, so it loses its meaning.

## 3. Constraints

- Marketing notifications need explicit opt-in and an easy opt-out (App Store Review Guideline
  4.5.4; UWG §7 in Germany). Texts in „Sie“ (brand voice, owner decision 2026-12-04).
- Push payloads stay generic (no plate, nickname, name, text); this holds for local reminders too.
- All UI text through `packages/i18n` or the app's `src/lib/i18n.ts` (de first, then en).
- Accessibility rules of AGENTS.md §8 (24 px targets, contrast tokens, reduced motion).
- iOS notification sounds must be `.wav`, `.aiff` or `.caf` (linear PCM / IMA4 / µ-law / a-law),
  under 30 s, bundled in the app. MP3 is not accepted.
- Android channel sounds cannot change after a channel exists: a new sound needs a new channel id.
- A native change (config plugin `sounds`) needs a raised `version` (main is already at 1.4.0, not yet
  released) and new store builds.

## 4. Approaches considered

Reminders

1. **Local notifications scheduled on the phone (chosen, agent's call).** `expo-notifications` is
   already in the app; no server, no new data, works offline, cancelled on the device at once after a
   purchase. Trade-off: if the user uninstalls or never opens the app again after subscribing on
   another device, the phone's schedule is only cancelled at the next app start.
2. Server push through the outbox. Central control and analytics, but a new marketing data flow,
   consent records on the server and FCM traffic for marketing. Too heavy for the benefit.
3. E-mail reminders. Owner did not ask for it; needs separate consent and a new template.

Series: **limited** (owner decision 2026-12-15) — after 1, 3, 7 and 14 days, then stop. Not daily.

Alert sound

1. **Own short sound, bundled, set per Android channel and in the APNs payload (chosen).** Only way to
   be recognisable.
2. Let users pick a system sound. Not distinctive, more UI.

## 5. Part A — design

### A1. „Später“ on the paywall

- `/tarif` gets a text button „Später“ (en „Later“) under the checkout buttons, visible in the sign-up
  (`newAccount`) and whenever the screen was opened without a back stack. When opened with a back
  stack (from Start or Fahrzeuge), the normal back button is enough.
- Tapping it opens a small sheet: title „Sollen wir Sie erinnern?“, text explaining at most four
  reminders in the next two weeks, buttons „Ja, erinnern“ / „Nein danke“. Either answer leads to
  `router.replace('/')` (Start).
- „Ja, erinnern“ asks for the notification permission first if it is still `undetermined` (the
  system prompt). If the user denies it, nothing is scheduled and no error is shown.

### A0. Who counts as „no plan“ (agent's call)

`GET /v1/billing/subscription` returns `null` also for expired, withdrawn, refunded and paused
contracts. A2's lock cards, A3 and A4 apply **only to accounts that never had a contract**
(`newAccount` from `GET /v1/me/profile`). Former customers see today's screens: their 90-day alert
history stays visible (alerts are never blocked), Start keeps its „Tarif wählen“ hero, no daily
paywall and no reminders; paused Play subscribers (`409 subscription_paused`) are never pushed to
`/tarif`.

### A2. Browsing without a plan

Start (`(tabs)/index.tsx`, `sub === null`) keeps its hero („Schützen Sie Ihr Auto“, „Tarif wählen“) and
gets below it a short „So funktioniert ParkShield“ block (agent's call on the content):

1. A sample alert card styled like a real one („Licht ist an“, „vor 2 Min.“), labelled „Beispiel“.
2. A sample decal image with a large „MUSTER“ overlay. It is a **static bundled image whose QR code
   encodes nothing that resolves** (e.g. `https://park-shield.de/` or a fixed pattern), never a real or
   test code from the API.
3. Three lines: alert in the app → reminder after 10 min → one SMS after 30 min.

Warnungen and Fahrzeuge tabs without a plan show an empty-state card with a lock icon, one sentence on
what the tab will hold and „Jetzt schützen“ → `/tarif`. (Fahrzeuge already has such a button at line
150; Warnungen gets the same pattern.) Konto works as today (sign-out, language, data, help).

### A3. Paywall again on app start

On a cold start with no plan, the app pushes `/tarif` (with back stack, so it can be closed) at most
once per 24 h. Stored on the device (`ps.paywallShownAt`). Never while an alert or chat is open from a
notification.

### A4. Subscribe reminders

- **One series per device, ever (agent's call).** The „Sollen wir Sie erinnern?“ sheet appears only
  the first time „Später“ is tapped; after „Ja“ or „Nein danke“ the choice is stored
  (`ps.subscribeReminders` = `on` / `off`, plus `ps.subscribeRemindersStartedAt`) and later „Später“
  taps just close the paywall. Re-scheduling never restarts the series: the Konto switch only
  schedules the dates of the original series that are still in the future.
- Scheduled when the user taps „Ja, erinnern“: local notifications at +1, +3, +7 and +14 days, 18:00
  local time (agent's call: after work, not at night), each with its own identifier
  `ps-subscribe-1…4`.
- Texts (de, en to match), generic, no personal data, agent's draft for the owner to edit:
  1. „Ihr Auto ist noch nicht geschützt. In 2 Minuten ist es erreichbar.“
  2. „Was passiert, wenn jemand Ihr Licht bemerkt? Mit ParkShield erfahren Sie es sofort.“
  3. „19,99 € im Jahr – ein Aufkleber, und Sie sind erreichbar, ohne Ihre Nummer zu zeigen.“
  4. „Letzte Erinnerung: Schützen Sie Ihr Auto mit ParkShield.“
  Price text from the existing price source, never hard-coded.
- Default system sound, Android channel `reminders` (importance DEFAULT, name „Erinnerungen“), never
  the alert channel and never the alert sound.
- A tap opens `/tarif`.
- Cancelled at once when a subscription becomes active (any source: Stripe, store, complimentary),
  on sign-out, and on every app start that finds an active plan.
- Konto → Benachrichtigungen gets a switch „Erinnerungen zum Abschluss“ (shown only without a plan):
  off cancels all; on re-schedules the remaining ones from today.
- The choice is stored on the device only (`ps.subscribeReminders`). Nothing new on the server.

### A5. Tests (Jest, `npm --prefix apps/mobile test`)

- Pure scheduler: given a start date and the choice, the four trigger dates; cancel on plan.
- `gateTarget` unchanged; a new pure `shouldShowPaywall(lastShownAt, now, hasPlan)`.
- i18n parity for the new keys.

## 6. Part B — design

- Sound: ElevenLabs SFX generation `LY3EIaN9cNrAYN6rMDmf` (flow „ParkShield alert sound“, „three quick
  warm marimba notes ascending“), chosen by the owner 2026-12-15. Before release the owner confirms
  that the ElevenLabs plan allows commercial use.
- Converted from MP3 to 16-bit PCM `.wav` (mono, 44.1 kHz), trimmed of leading silence, peak
  normalised; stored as `apps/mobile/assets/sounds/ps_alert.wav`. File names: lower case, no hyphen
  (Android raw resource rule).
- `app.config.ts`: `['expo-notifications', { sounds: ['./assets/sounds/ps_alert.wav'], … }]`.
- Android: new channel `alerts_v2` (same name, importance MAX, vibration as today,
  `sound: 'ps_alert.wav'`). The old `alerts` channel **stays and is never deleted**: older builds use
  it, and on 1.4.0 it keeps carrying the pushes that are not alerts (agent's call).
- Channel must exist before the device registers its token (already the order in
  `configureNotifications`); the device registration reports `appVersion`.
- API `providers/fcm.ts`: `fcmBody` learns the push kind and the device's app version. **Sound kinds
  (agent's call):** a new alert, the decal test, the 10-minute owner reminder, `followup` („person
  still waiting“) and a new chat message. For those, and only on devices with `app_version >= 1.4.0`:
  Android `channel_id: 'alerts_v2'`, `sound: 'ps_alert'`; iOS `aps.sound: 'ps_alert.wav'`. Older
  devices keep `alerts` / `default` (iOS would fall back to the default sound anyway; Android needs
  the check). **Default sound on the `alerts` channel:** `waiting` („Ich warte“ of „Bin gleich
  zurück“, never escalated), the other „Bin gleich zurück“ pushes and the welcome-print reminder.
- Tests: `fcmBody` unit tests for both version branches and the kinds.

## 7. Left to the builder

- Exact component structure, styling of the sample cards, sheet implementation.
- Where the cancel-on-plan hook sits (subscription store / `erfolg.tsx`).
- How to compare versions (`app_version` is a free string up to 20 characters).
- The conversion tool for the WAV (e.g. `ffmpeg-static` once, file committed; no runtime dependency).

## 8. Shipping

- Both parts with the 1.4.0 store builds (`docs/handover.md` §49): test builds on the `preview`
  channel first (Part A fixes may follow there by EAS Update), then the store builds and review.
  Update `docs/handover.md` and `docs/status.md`.
- The API part of B (version-gated `fcmBody`) may be deployed before the store release: older builds
  are unaffected by the version check.
- Store privacy labels unchanged (no new data). Lawyer note: subscribe reminders are advertising with
  in-app consent; add a line to `LEGAL_REVIEW.md`.
