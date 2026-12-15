# Paywall „Später“, subscribe reminders and alert sound — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** New accounts can leave the paywall, look around, get at most four opt-in subscribe reminders,
and real alerts play our own marimba sound.

**Architecture:** App-only state for Part A (local notifications via `expo-notifications`, device flags in
SecureStore, no API change). Part B bundles a WAV through the `expo-notifications` config plugin, adds the
Android channel `alerts_v2`, and the API's `fcmBody` picks channel and sound from a new `sound` field that
the dispatcher sets per push kind and device app version.

**Tech Stack:** Expo SDK 58, Expo Router, expo-notifications, expo-secure-store, Jest (app); NestJS,
Vitest (API).

**Spec:** `docs/superpowers/specs/2026-12-15-paywall-later-and-alert-sound-design.md`

## Global Constraints

- Texts in „Sie“; every new text in `apps/mobile/src/lib/i18n.ts`, `de` first, same key in `en`.
- Reminders: one series per device, at +1, +3, +7, +14 days, 18:00 local, default sound, channel `reminders`.
- Part A applies only when `newAccount === true` and `GET /v1/billing/subscription` returns `null`.
- Sound file `apps/mobile/assets/sounds/ps_alert.wav` (16-bit PCM, mono, 44.1 kHz).
- Android channel `alerts_v2` for sound kinds; `alerts` is never deleted.
- Sound only for devices with `app_version >= 1.4.0`.
- Push payloads stay generic (no plate, nickname, name, text).
- Shipping with the 1.4.0 store release; `version` in `app.config.ts` stays `1.4.0`.

## Review Focus

- A user who subscribes on another device (or via the website/Stripe) still has scheduled reminders on
  this phone: they must be cancelled the next time Home loads with a plan.
- Notification permission denied after „Ja, erinnern“: nothing scheduled, no error, choice still stored.
- Sign-out on a shared phone: reminders and the reminder choice are cleared (next account starts fresh).
- `app_version` strings that are not semver (`null`, `"1.4"`, `"1.10.0"`, `"dev"`): only real `>= 1.4.0`
  gets the sound; `1.10.0 > 1.4.0`.
- A former customer (`newAccount === false`, plan `null`): no lock card on Warnungen, no daily paywall,
  no reminder sheet.

---

### Task 1: Subscribe reminder logic and storage

**Files:**
- Modify: `apps/mobile/src/lib/prefs.ts` (string values)
- Create: `apps/mobile/src/lib/subscribe-reminders.ts`
- Test: `apps/mobile/src/lib/subscribe-reminders.test.ts`

**Interfaces:**
- Produces in `prefs.ts`: `getValue(key: ValueKey): Promise<string | null>`, `setValue(key: ValueKey, v: string | null): Promise<void>`,
  `type ValueKey = 'subscribeReminders' | 'subscribeRemindersStartedAt' | 'paywallShownAt'`
  (SecureStore keys `ps.subscribeReminders`, `ps.subscribeRemindersStartedAt`, `ps.paywallShownAt`);
  `clearAccountFlags()` also clears all three.
- Produces in `subscribe-reminders.ts`:
  - `REMINDER_DAYS = [1, 3, 7, 14] as const`, `REMINDER_HOUR = 18`, `REMINDER_CHANNEL = 'reminders'`
  - `reminderDates(startedAt: Date): Date[]` — the four dates, local 18:00 on day +n.
  - `futureReminders(startedAt: Date, now: Date): { index: number; date: Date }[]` — only dates after `now`.
  - `shouldShowPaywall(lastShownAt: Date | null, now: Date): boolean` — true when null or ≥ 24 h ago.
  - `type ReminderChoice = 'on' | 'off' | null`; `reminderChoice(): Promise<ReminderChoice>`
  - `startReminders(): Promise<void>` — stores `on` + `startedAt = now` and schedules (asks permission
    first if `undetermined`; if not granted, stores the choice, schedules nothing).
  - `declineReminders(): Promise<void>` — stores `off`, cancels.
  - `setRemindersEnabled(on: boolean): Promise<void>` — Konto switch: off cancels; on schedules
    `futureReminders(original startedAt ?? now, now)` (never restarts the series).
  - `cancelReminders(): Promise<void>` — cancels identifiers `ps-subscribe-1…4`.
  - `syncReminders(hasPlan: boolean): Promise<void>` — `hasPlan` → `cancelReminders()`.
  - Notification content: title `ParkShield`, body `t('subscribeReminder1'…'4')` (3 uses
    `{ price: planPrice() }`), `data: { kind: 'subscribe' }`, Android `channelId: 'reminders'`,
    trigger `{ type: DATE, date }`, identifier `ps-subscribe-<index+1>`.

- [ ] **Step 1: Write the failing tests**

```ts
test('reminderDates: +1, +3, +7, +14 days at 18:00 local', () => {
  const d = reminderDates(new Date(2026, 11, 15, 9, 30));
  expect(d.map((x) => [x.getDate(), x.getHours(), x.getMinutes()])).toEqual([
    [16, 18, 0], [18, 18, 0], [22, 18, 0], [29, 18, 0],
  ]);
});
test('futureReminders keeps only the dates after now, with their index', () => {
  const start = new Date(2026, 11, 1, 10);
  expect(futureReminders(start, new Date(2026, 11, 5, 12)).map((r) => r.index)).toEqual([2, 3]);
  expect(futureReminders(start, new Date(2026, 11, 20))).toEqual([]);
});
test('shouldShowPaywall: never shown or ≥ 24 h ago', () => {
  const now = new Date(2026, 11, 15, 12);
  expect(shouldShowPaywall(null, now)).toBe(true);
  expect(shouldShowPaywall(new Date(2026, 11, 14, 12, 1), now)).toBe(false);
  expect(shouldShowPaywall(new Date(2026, 11, 14, 12), now)).toBe(true);
});
test('startReminders schedules four with ids ps-subscribe-1..4 on channel reminders', async () => { /* mock expo-notifications, expect scheduleNotificationAsync ×4 */ });
test('startReminders with permission denied stores "on" and schedules nothing', async () => {});
test('setRemindersEnabled(true) after 5 days schedules only the remaining two, from the original start', async () => {});
test('syncReminders(true) cancels all four ids', async () => {});
test('clearAccountFlags clears the three values', async () => {});
```

- [ ] **Step 2: Run** `npm --prefix apps/mobile test -- subscribe-reminders` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `prefs.ts` values and `subscribe-reminders.ts` as above; add i18n keys
  `subscribeReminder1..4` (texts below) in `de` and `en`.
  - de: 1 „Ihr Auto ist noch nicht geschützt. In 2 Minuten ist es erreichbar.“ · 2 „Was passiert, wenn jemand
    Ihr Licht bemerkt? Mit ParkShield erfahren Sie es sofort.“ · 3 „{price} im Jahr – ein Aufkleber, und Sie
    sind erreichbar, ohne Ihre Nummer zu zeigen.“ · 4 „Letzte Erinnerung: Schützen Sie Ihr Auto mit ParkShield.“
  - en: 1 „Your car is not protected yet. It takes 2 minutes to make it reachable.“ · 2 „What if someone
    notices your lights are on? With ParkShield you know at once.“ · 3 „{price} a year – one decal, and you
    are reachable without showing your number.“ · 4 „Last reminder: protect your car with ParkShield.“
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): subscribe reminder schedule and device values`.

### Task 2: „Später“ on the paywall, the reminder question, paywall once per 24 h

**Files:**
- Create: `apps/mobile/src/lib/plan-state.ts`
- Modify: `apps/mobile/src/app/tarif.tsx`, `apps/mobile/src/app/(tabs)/index.tsx`, `apps/mobile/src/lib/i18n.ts`
- Test: `apps/mobile/src/__tests__/paywall-later.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`reminderChoice`, `startReminders`, `declineReminders`, `shouldShowPaywall`,
  `syncReminders`, `getValue/setValue('paywallShownAt')`).
- Produces: `usePlanState(): { sub: SubscriptionSummary | null | undefined; noPlanYet: boolean | undefined; reload(): Promise<void> }`
  in `plan-state.ts` — `noPlanYet = newAccount && sub === null` (undefined while loading), reloads on focus.

- [ ] **Step 1: Write the failing tests** (`paywall-later.test.tsx`, existing screen-test style with
  mocked `api` and `expo-router`):
  - `„Später“ is shown for a new account and hidden for a former customer` (testID `paywall-later`).
  - `first „Später“ asks once: „Ja, erinnern“ calls startReminders, then replaces to "/"` (mock
    `Alert.alert`, press its second button).
  - `„Nein danke“ calls declineReminders and goes to "/"`.
  - `second „Später“ (choice stored) asks nothing and goes back` (`router.back` when `canGoBack()`,
    else `replace('/')`).
  - `Home pushes /tarif once when noPlanYet and paywallShownAt is null, and stores the time`;
    `not again within 24 h`; `never for a former customer`.
  - `Home with a plan calls syncReminders(true)`.
- [ ] **Step 2: Run** `npm --prefix apps/mobile test -- paywall-later` — Expected: FAIL.
- [ ] **Step 3: Implement.** `tarif.tsx`: a `variant="ghost"` button `t('paywallLater')` below
  `CheckoutForm` when `newAccount`; the question with `Alert.alert(t('remindAskTitle'), t('remindAskText'),
  [{ text: t('remindAskNo') }, { text: t('remindAskYes') }])`. Home: `load()` calls `syncReminders(Boolean(s))`;
  a module-level `askedThisRun` so the 24-h paywall check runs once per app start.
  i18n de/en: `paywallLater` „Später“/„Later“; `remindAskTitle` „Sollen wir Sie erinnern?“/„Shall we remind
  you?“; `remindAskText` „Höchstens viermal in den nächsten zwei Wochen. Sie können es unter Konto
  jederzeit ausschalten.“/„At most four times over the next two weeks. You can switch it off under Account
  at any time.“; `remindAskYes` „Ja, erinnern“/„Yes, remind me“; `remindAskNo` „Nein danke“/„No thanks“.
- [ ] **Step 4: Run** the same command — Expected: PASS; also `npm --prefix apps/mobile test -- home navigation` stays green.
- [ ] **Step 5: Commit** `feat(app): leave the paywall with „Später“, ask once about reminders`.

### Task 3: Browsing without a plan, reminder taps, Konto switch, channel

**Files:**
- Create: `apps/mobile/src/components/no-plan.tsx`, `apps/mobile/assets/sample-decal.png`
- Modify: `scripts/landing-decals.ts` (also writes the PNG), `apps/mobile/src/app/(tabs)/index.tsx`,
  `apps/mobile/src/app/(tabs)/alerts.tsx`, `apps/mobile/src/app/(tabs)/konto.tsx`,
  `apps/mobile/src/lib/push.ts`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/lib/i18n.ts`
- Test: `apps/mobile/src/__tests__/no-plan.test.tsx`

**Interfaces:**
- Consumes: Task 2 `usePlanState`, Task 1 `reminderChoice`, `setRemindersEnabled`, `REMINDER_CHANNEL`.
- Produces: `<HowItWorks />` (sample alert card „Beispiel“, sample decal image with „MUSTER“ overlay,
  three steps) and `<LockedTab text={string} />` (lock icon, text, „Jetzt schützen“ → `/tarif`) in
  `no-plan.tsx`; `subscribePushOf(data): boolean` in `push.ts` (`data.kind === 'subscribe'`).

- [ ] **Step 1: Write the failing tests** (`no-plan.test.tsx`):
  - `Home for a new account without plan shows home-no-plan and how-it-works with the sample decal`
    (testIDs `how-it-works`, `sample-decal`, text „MUSTER“).
  - `Warnungen shows locked-alerts for a new account without plan and the normal list for a former customer`.
  - `Konto shows the reminder switch (testID reminder-switch) only when noPlanYet; toggling calls setRemindersEnabled`.
  - `subscribePushOf({ kind: 'subscribe' }) is true, other kinds false`.
- [ ] **Step 2: Run** `npm --prefix apps/mobile test -- no-plan` — Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `landing-decals.ts`: render the existing `decal-classic` SVG (code `BEISPIEL`, which no vehicle has) to
    `apps/mobile/assets/sample-decal.png`, 600 px wide, with `sharp` (already an API dependency); run it once
    with `npx tsx scripts/landing-decals.ts` and commit the PNG.
  - `push.ts` `configureNotifications`: Android channel `reminders` (name „Erinnerungen“/„Reminders“,
    importance DEFAULT, sound `default`).
  - `_layout.tsx`: in the response handler, `subscribePushOf` → `router.push('/tarif')` before
    `handleResponse`.
  - i18n de/en: `howItWorksTitle` „So funktioniert ParkShield“/„How ParkShield works“; `sampleBadge`
    „Beispiel“/„Example“; `sampleAlertTitle` „Licht ist an“/„Lights are on“; `sampleAlertAgo` „vor 2 Min.“/
    „2 min ago“; `sampleDecalOverlay` „MUSTER“/„SAMPLE“; `howStep1` „Jemand meldet ein Problem – Sie bekommen
    eine Mitteilung in der App.“/„Someone reports a problem – you get a notification in the app.“;
    `howStep2` „Nach 10 Minuten ohne Reaktion erinnern wir Sie.“/„After 10 minutes without a reaction we
    remind you.“; `howStep3` „Nach 30 Minuten kommt eine SMS.“/„After 30 minutes an SMS follows.“;
    `lockedAlertsText` „Hier sehen Sie Warnungen zu Ihrem Auto, sobald es geschützt ist.“/„Alerts about your
    car appear here once it is protected.“; `lockedCta` „Jetzt schützen“/„Protect now“; `reminderSwitch`
    „Erinnerungen zum Abschluss“/„Subscription reminders“.
- [ ] **Step 4: Run** `npm --prefix apps/mobile test` (all) — Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): browse without a plan, reminder taps open the plan`.

### Task 4: Alert sound in the app (native)

**Files:**
- Create: `apps/mobile/assets/sounds/ps_alert.wav`
- Modify: `apps/mobile/app.config.ts`, `apps/mobile/src/lib/push.ts`, `packages/shared` only if the
  channel name constant lives there (else `apps/mobile/src/lib/push.ts`)
- Test: `apps/mobile/src/__tests__/push-setup.test.tsx`

**Interfaces:**
- Produces: Android channel id `alerts_v2` (constant `ALERT_SOUND_CHANNEL`), sound name `ps_alert.wav`.

- [ ] **Step 1: Write the failing test** in `push-setup.test.tsx`: `configureNotifications creates
  alerts_v2 with sound ps_alert.wav and importance MAX, keeps alerts, and creates reminders`.
- [ ] **Step 2: Run** `npm --prefix apps/mobile test -- push-setup` — Expected: FAIL.
- [ ] **Step 3: Implement.** Download generation `LY3EIaN9cNrAYN6rMDmf` (MP3) into the scratchpad,
  convert once with `npx ffmpeg-static`'s binary: `-af silenceremove=start_periods=1:start_threshold=-50dB,loudnorm -ac 1 -ar 44100 -c:a pcm_s16le`,
  check duration < 3 s. `app.config.ts`: `sounds: ['./assets/sounds/ps_alert.wav']` in the
  `expo-notifications` options. `configureNotifications`: add `alerts_v2` (same name, vibration as `alerts`,
  `sound: 'ps_alert.wav'`).
- [ ] **Step 4: Run** the test — Expected: PASS. `npm --prefix apps/mobile run typecheck` — no errors.
- [ ] **Step 5: Commit** `feat(app): own alert sound on the channel alerts_v2`.

### Task 5: Alert sound in the API

**Files:**
- Modify: `apps/api/src/providers/ports.ts`, `apps/api/src/providers/fcm.ts`,
  `apps/api/src/notifications/dispatch.service.ts`
- Create: `apps/api/src/notifications/app-version.ts`
- Test: `apps/api/src/providers/fcm.test.ts` (or the existing fcm test file), `apps/api/src/notifications/app-version.test.ts`

**Interfaces:**
- Produces: `AppPushMessage.sound?: 'alert'`; `appVersionAtLeast(v: string | null, min: string): boolean`;
  `ALERT_SOUND_MIN_VERSION = '1.4.0'`.

- [ ] **Step 1: Write the failing tests:**

```ts
test('appVersionAtLeast', () => {
  expect(appVersionAtLeast('1.4.0', '1.4.0')).toBe(true);
  expect(appVersionAtLeast('1.10.0', '1.4.0')).toBe(true);
  expect(appVersionAtLeast('1.3.9', '1.4.0')).toBe(false);
  expect(appVersionAtLeast('1.4', '1.4.0')).toBe(true);
  expect(appVersionAtLeast(null, '1.4.0')).toBe(false);
  expect(appVersionAtLeast('dev', '1.4.0')).toBe(false);
});
test('fcmBody with sound alert: alerts_v2, ps_alert, aps.sound ps_alert.wav', () => {
  const b = fcmBody({ ...base, sound: 'alert' });
  expect(b.message.android.notification).toMatchObject({ channel_id: 'alerts_v2', sound: 'ps_alert' });
  expect(b.message.apns.payload.aps.sound).toBe('ps_alert.wav');
});
test('fcmBody without sound keeps alerts and default', () => {
  const b = fcmBody(base);
  expect(b.message.android.notification.channel_id).toBe('alerts');
  expect(b.message.android.notification).not.toHaveProperty('sound');
  expect(b.message.apns.payload.aps.sound).toBe('default');
});
```
  Plus a dispatcher integration test (harness, `registerAppDevice` with `appVersion`): a new alert to a
  1.4.0 device sends `sound: 'alert'`; to a 1.3.0 device no sound; a `waiting` alert never.
- [ ] **Step 2: Run** `cd apps/api && npx vitest run src/providers src/notifications` — Expected: FAIL.
- [ ] **Step 3: Implement.** `deliver()` and `chatMessage()` select `app_version` and set
  `sound: 'alert'` when `appVersionAtLeast(d.app_version, ALERT_SOUND_MIN_VERSION)` and the alert is not
  `alert_type === 'waiting'`. Vehicle-status and welcome-print pushes unchanged.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): own alert sound for app 1.4.0 and newer`.

### Task 6: Whole check, docs, push

- [ ] Run `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm --prefix apps/mobile test`,
  `npm --prefix apps/mobile run typecheck`, `cd apps/api && npx vitest run src/providers src/notifications`
  — all green.
- [ ] `docs/handover.md` §79 and `docs/status.md`: built, not released; `LEGAL_REVIEW.md` line on subscribe
  reminders (advertising with in-app consent).
- [ ] Commit and push to `main`.

### Task 7: End-to-end on the connected Android phone

- [ ] Deploy the API to the test server (`infra/single/deploy.sh`), check `/v1/ready`.
- [ ] Build a `preview` Android APK of 1.4.0 (EAS or local release build with the Firebase file) pointing
  at `https://test.park-shield.de`, install with `adb install` (the Play build 1.3.0 on the phone has a
  different signature: uninstalling it needs the owner's OK).
- [ ] Scenarios: sign up → paywall → „Später“ → „Ja, erinnern“ → Home with „So funktioniert“, Warnungen
  locked, Konto switch on; `adb shell dumpsys notification` / `dumpsys alarm` shows the scheduled
  reminders; switch off → gone; kill and restart → paywall once, not again on a second restart; buy with
  the Stripe test card → reminders cancelled; add vehicle, „Aufkleber testen“, scan → push plays the
  marimba sound on `alerts_v2` (`adb shell dumpsys notification --noredact` shows the channel); „Ich warte“
  uses the default sound.
- [ ] Record the results in `docs/handover.md` §79, commit, push.
