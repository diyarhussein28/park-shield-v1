# Sign-up funnel, e-mail-only sign-up and demo tour — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Find out where new users stop (anonymous step counters), remove the data we ask for before
payment (e-mail only; mobile number after payment and optional; name and address only for a printed
sticker), and let people try the app in a demo with a guided tour before they pay.

**Architecture:** Three parts in order. (1) A public, rate-limited `POST /v1/app/funnel` stores daily
counts per step, platform and app version with no user, device or IP; the app sends each step once per
install; ops shows the counts on its dashboard. (2) The API drops the profile and phone gates of the
checkout and the store purchase, makes the SMS number removable and the escalation SMS skip owners
without one, and creates the welcome letter only after a sticker order; the app's gate no longer forces
`/profil`, and a new screen after payment sets up alerts (push first, then an optional SMS number).
(3) A demo inside the app (local data only, no account, no API) with a spotlight tour, reachable from the
welcome slides and the paywall; its QR code opens a new website page `/demo`.

**Tech Stack:** NestJS 12 + Kysely + PostgreSQL 18 (dbmate), Next.js 16 (web, ops), Expo SDK 58 + Expo
Router (app, JavaScript only: no new native module), Vitest (API), Jest (app), Playwright (E2E).

**Spec:** this conversation's owner decisions of 2026-12-18 (recorded in `docs/handover.md` §82):
e-mail-only sign-up; after payment ask how to be alerted, the SMS only with consent; name and address only
when ordering the sticker; the welcome letter only with a sticker order; a demo with a moving guided tour
that returns to the paywall; the lawyer approved the changed legal texts.

## Global Constraints

- Every UI text goes through `packages/i18n` (website, ops) or `apps/mobile/src/lib/i18n.ts` (app-only),
  German first, the same key in English; app texts address the user with „Sie“.
- Counters store **no** user id, session, device id, IP address or free text: only `day`, `step`,
  `platform` (`ios`|`android`), `app_version` (`^\d+\.\d+\.\d+$`) and `count`.
- New public route → entry in `apps/api/src/security/routes.test.ts` with its rate limit (`funnel.ip`).
- Limits come from `RATE_LIMITS` / `app_settings` (`ratelimit.funnel.ip`, default 300 per hour per
  truncated IP), never hard-coded in the handler.
- Ops: the funnel numbers sit in the existing audited `GET /ops/v1/overview`, gated by the permission
  that already gates `customers` there.
- The app change stays JavaScript-only (EAS Update to runtime `1.5.0`); no new native dependency.
- Old app builds (≤ 1.5.0 without the update) keep working: the API still accepts `PUT /v1/me/profile`
  and phone linking; it only stops requiring them.
- Accessibility: tour and demo meet WCAG 2.2 AA as the rest of the app (skip button, screen-reader
  labels, no motion with „Bewegung reduzieren“, 44 pt targets).
- The demo never calls the API, never creates a code, never sends a real alert.

## Review Focus

- An owner without a verified number gets an alert: the escalation must not mark `sms_sent` or show
  „SMS gesendet“; the reminder push still works (Task 5 test).
- A store purchase or Stripe checkout by an account with no profile at all (Task 4 test), including the
  Stripe prefill being skipped instead of throwing.
- A customer who paid but never orders a sticker: no welcome letter and no endless „Anhang
  fehlgeschlagen“ retries in the internal payment mail (Task 6 test).
- The funnel endpoint hit with garbage (unknown step, long version string, missing platform) or in a loop:
  400 / 429, nothing stored (Task 1 tests).
- The demo notification tapped while the app is signed out or signed in: it opens the demo alert, never
  `/alerts/[id]` with a fake id (Task 10 test).

---

## Part 1 — anonymous step counters

### Task 1: Funnel API

**Files:**
- Create: `packages/shared/src/funnel.ts` (export from `packages/shared/src/index.ts`)
- Create: `db/migrations/20261219000000_funnel_counts.sql`
- Create: `apps/api/src/funnel/funnel.controller.ts`, `funnel.service.ts`, `funnel.test.ts`
- Modify: `apps/api/src/apps.ts` (register in the public app module), `core/rate-limit.service.ts`
  (`'funnel.ip': { max: 300, windowSeconds: 3600 }`), `security/routes.test.ts`
  (`'POST /v1/app/funnel': { kind: 'rate', limits: ['funnel.ip'] }`), `db/types.generated.ts` (`npm run db:types`)

**Interfaces:**
- Produces: `FUNNEL_STEPS` (readonly tuple), `type FunnelStep`, `isFunnelStep(v: unknown): v is FunnelStep`.
  Steps: `welcome_1`…`welcome_5`, `demo_open`, `demo_alert`, `demo_done`, `register_open`,
  `register_code_sent`, `register_done`, `paywall_view`, `paywall_buy_year`, `paywall_buy_lifetime`,
  `paywall_later`, `purchase_done`, `purchase_cancelled`, `purchase_failed`, `alerts_setup_view`,
  `push_allowed`, `push_denied`, `sms_linked`, `sms_skipped`, `sticker_order_done`.
- Produces: `POST /v1/app/funnel` body `{ step: FunnelStep, platform: 'ios'|'android', appVersion: string }` → 204.
- Produces: table `funnel_counts(day date, step varchar(40), platform varchar(10), app_version varchar(20), count integer, PRIMARY KEY (day, step, platform, app_version))`.

- [ ] Step 1: tests in `funnel.test.ts`: „counts a step per day, platform and version“ (two posts → `count` 2);
  „rejects an unknown step, a bad platform and a bad version with 400 and stores nothing“; „the table has
  no column that could identify a person“ (columns are exactly day, step, platform, app_version, count);
  „answers 429 after the limit“ (`setSetting('ratelimit.funnel.ip', {max:2,windowSeconds:60})`).
- [ ] Step 2: run `cd apps/api && npx vitest run src/funnel` → FAIL (route missing).
- [ ] Step 3: migration (up/down), `npm run db:migrate && npm run db:types`; service `count(step, platform, appVersion): Promise<void>`
  as an upsert `count = funnel_counts.count + 1` on `(now() AT TIME ZONE 'UTC')::date`; controller with
  `@SkipCsrf()`, zod body, `limits.enforce('funnel.ip', truncateIp(req.ip))`, 204.
- [ ] Step 4: run the funnel tests and `npx vitest run src/security` → PASS.
- [ ] Step 5: commit `feat(api): anonymous sign-up step counters`.

### Task 2: Funnel on the ops dashboard

**Files:** Modify `apps/api/src/ops/overview.service.ts` (+ `ops.test.ts`), `apps/ops/app/dashboard.tsx`,
`packages/i18n/src/messages/{de,en}.ts` (`opsHome.funnel*`).

**Interfaces:** Consumes `funnel_counts`, `FUNNEL_STEPS`. Produces `Overview.funnel: { days: 7|30; steps: { step: FunnelStep; ios: number; android: number }[] }[] | null`
(null without the customers permission).

- [ ] Step 1: test in `ops.test.ts` „the dashboard shows the sign-up steps for 7 and 30 days to staff with
  the customers permission only“ (insert rows, expect sums; support role without the permission → `funnel: null`).
- [ ] Step 2: run → FAIL. Step 3: implement (one grouped query, every step listed even with 0, in `FUNNEL_STEPS` order);
  dashboard section „Anmelde-Schritte (anonym)“ as a table: step label, iPhone, Android, 7/30-day switch as two tables.
- [ ] Step 4: `npx vitest run src/ops/ops.test.ts`, `npm run typecheck`, i18n parity test → PASS. Step 5: commit.

### Task 3: App sends the steps

**Files:** Create `apps/mobile/src/lib/funnel.ts` (+ `funnel.test.ts`); modify `willkommen.tsx`,
`registrieren.tsx`, `components/email-code.tsx`, `tarif.tsx`, `components/subscription.tsx`
(`CheckoutForm`), `fahrzeug/drucken/[id].tsx`, `lib/prefs.ts`.

**Interfaces:** Produces `track(step: FunnelStep): void` — fire-and-forget, never throws, no auth header,
sends each step at most once per install (sent steps kept in SecureStore/prefs key `ps.funnel`); Part 2 and
Part 3 call it for their steps.

- [ ] Step 1: tests: „sends a step once per install“, „a failed request is swallowed and retried on the next call“,
  „sends platform and app version, no Authorization header“.
- [ ] Step 2–4: implement and wire: each welcome slide on view, `register_open`, `register_code_sent`,
  `register_done` (code accepted), `paywall_view`, both buy taps, `paywall_later`, `purchase_done`
  (`onPaid`), `purchase_cancelled` (store user-cancel), `purchase_failed` (other checkout error),
  `sticker_order_done`. Run `npm --prefix apps/mobile test` → PASS. Step 5: commit.

## Part 2 — e-mail-only sign-up

### Task 4: API stops requiring profile and phone

**Files:** `billing/billing.service.ts` (365-369, 405), `billing/store-sync.service.ts` (301-304),
`channels/channels.controller.ts` (133-140) + service, `profile/profile.service.ts` doc comment, tests
`profile/profile.test.ts`, `billing/billing.test.ts`, `channels/channels.test.ts`, `test/harness.ts`
(`subscribe` without `completeProfile`/`linkSmsDirect` unless asked).

- [ ] Step 1: tests: „an account with only an e-mail can check out (Stripe) and prepare a store purchase“;
  „Stripe is prefilled with the profile address only when there is one“; „the SMS number can be removed
  (204) and linked again“. Replace the `profile_incomplete` / `phone_required` expectations.
- [ ] Step 2: run → FAIL. Step 3: remove both gates; `if (address) await this.payments.updateCustomer(...)`;
  `DELETE /v1/channels/sms` deletes the user's sms channel rows (audit `user.phone_removed`).
- [ ] Step 4: `npx vitest run src/profile src/billing src/channels` → PASS. Step 5: commit.

### Task 5: Escalation SMS only with a number

**Files:** `notifications/owner-reminder.service.ts` (`sweepSms`), its test file.

- [ ] Step 1: test „an owner without a verified number: no SMS step, no `sms_sent`, the alert stays at
  `reminder_sent`; with a number the SMS is queued as before“.
- [ ] Step 2: FAIL. Step 3: in `sweepSms`, first `UPDATE alerts SET sms_due_at = NULL` for due alerts whose
  owner has no enabled, verified, opted-in sms channel, then the existing statement restricted to owners
  who have one. Step 4: PASS. Step 5: commit.

### Task 6: Welcome letter only with a sticker order

**Files:** `letters/welcome-letters.service.ts` (`check`, `address`), `orders/orders.service.ts` (queue
`welcome_letter.check` when an order is placed free or marked paid), `billing/payment-notify.service.ts`,
tests `letters/letters.test.ts`, `billing/payment-notify.test.ts`, `e2e/tests/welcome-letters.spec.ts`;
texts `opsLetters.none`.

**Interfaces:** `check(userId)` → `'created'|'exists'|'waiting'`: `waiting` until the customer has a live
subscription, a vehicle and a decal order whose status is not `pending_payment`, `canceled` or
`refunded`. Address order: newest such order's shipping address, then profile, then Stripe billing.

- [ ] Step 1: tests: „pay + vehicle, no sticker order: no letter“; „the first sticker order creates exactly
  one letter, addressed to the order's shipping address“; „a paid 3 € print also triggers it“; internal
  payment mail for a subscription without a sticker order says „Kein Willkommensbrief: noch keine
  Aufkleber-Bestellung“ and queues no attachment retry.
- [ ] Step 2: FAIL. Step 3: implement (drop the `completed_later` skip and the profile requirement). Step 4:
  `npx vitest run src/letters src/billing src/orders` → PASS. Step 5: commit.

### Task 7: App flow without profile and phone

**Files:** `app/_layout.tsx` (`gateTarget`), `app/registrieren.tsx` (`SIGNUP_STEPS = 3`), `app/profil.tsx`
(edit only), `app/app-sperre.tsx`, `app/tarif.tsx`, `app/erfolg.tsx`, create `app/benachrichtigung-einrichten.tsx`,
`components/phone-setup.tsx` (optional skip), `(tabs)/konto.tsx`, `lib/setup.ts`, `lib/i18n.ts`; tests
`__tests__/redesign.test.tsx`, `paywall-later.test.tsx`, `push-setup.test.tsx`, `portal-screens.test.tsx`.

**Interfaces:** `gateTarget(s: { signedIn; first; onboarded; lockEnabled })` — signed in on
anmelden/registrieren/willkommen → `/app-sperre?next=tarif` for a new account, `/` (or `/app-sperre?next=home`) otherwise;
never `/profil`. New route `/benachrichtigung-einrichten` (params none): step 1 push (`requestPermission`,
tracks `push_allowed`/`push_denied`), step 2 SMS with `PhoneVerify` and a „Überspringen“ button (tracks
`sms_linked`/`sms_skipped`), then `replace('/erfolg', {kind:'paid'})`. `tarif` `onPaid` →
`/benachrichtigung-einrichten`.

- [ ] Step 1: tests: gate never sends to `/profil`; sign-up = Registrieren (1/3) → Face ID (2/3) → Tarif (3/3);
  after payment the alerts screen appears, SMS can be skipped, then the success screen; „Ihre Angaben“ in
  Konto still edits name and address; the sticker order form works with no profile (empty form).
- [ ] Step 2: FAIL. Step 3: implement; `/profil` without a flow param = edit. Step 4: `npm --prefix apps/mobile test`
  and `npm --prefix apps/mobile run typecheck` → PASS. Step 5: commit.

### Task 8: Texts, legal pages, help, store docs

**Files:** `packages/i18n/src/messages/{de,en}.ts` (keys listed in the mapping: `landing.feature2Text`,
`landing.planF2`, `landing.faq3A`, `landing.channelSmsText`, `portal.how3Text`, `channels.*`,
`deliveryHelp.*`, `profile.*`, `checkout.phoneRequired`), `apps/mobile/src/lib/i18n.ts` (`ob2Text`,
`ob4Text`, `planF4`, `phoneIntro`, `phoneCompleteIntro`, `escPlannedSms`, `helpPhoneOk`, …),
`packages/shared/src/legal-content.ts` (Datenschutz §3: e-mail at sign-up; mobile number optional, only
for the SMS; name and address only for a sticker order; anonymous step counts without any identifier.
AGB §1: the SMS goes out when a number is confirmed), `apps/web/lib/help-articles.ts`,
`docs/store-listing.md` (privacy labels: name, address and phone optional / only for the sticker or SMS),
`LEGAL_REVIEW.md` §8/§9 note.

- [ ] Step 1: wording: the SMS becomes „optional: eine SMS nach 30 Minuten, wenn Sie Ihre Handynummer
  hinterlegt haben“. Step 2: update the text tests that pin old wording. Step 3: i18n parity, web
  `npm run typecheck`, `npm --prefix apps/mobile test` → PASS. Step 4: commit.

## Part 3 — demo with guided tour

### Task 9: Website page `/demo`

**Files:** `apps/web/app/demo/page.tsx`, `packages/i18n` (`demoPage.*`), e2e `e2e/tests/demo-page.spec.ts`.
Content: „Das ist ein Demo-Aufkleber“, what ParkShield does in three lines, store badges, no form.
- [ ] Test (`expectAccessible`, title, store links) → implement → PASS → commit.

### Task 10: Demo screens with local data

**Files:** create `apps/mobile/src/lib/demo.ts` (fixed data, `DEMO_SCAN_URL = WEB_URL + '/demo'`,
`demoQrPath` generated once by `scripts/demo-qr.ts` from the API's QR encoder),
`src/app/demo/{_layout,index,scan,warnung,fertig}.tsx`, `src/components/demo-qr.tsx`; modify
`_layout.tsx` (`demo` in `PUBLIC` and the profile-free set; a notification with `data.kind === 'demo'`
opens `/demo/warnung`), `lib/push.ts` (`demoPushOf`).

**Interfaces:** `startDemo(from: 'welcome'|'paywall')`, `finishDemo()` (→ `/tarif` when signed in,
else `/registrieren`); `fireDemoAlert(): Promise<void>` schedules an immediate local notification
(„ParkShield – Demo: Jemand möchte Sie erreichen“) in category `PS_ALERT`, or shows an in-app banner when
notifications are not allowed.

Flow: demo home (car „Mein Auto (Demo)“, protection active, sticker with QR) → „Aufkleber testen“ →
finder view (pick „Blockiert die Ausfahrt“, „Senden“) → the demo alert arrives → alert detail →
„Ich komme“ → „Die Person sieht jetzt: Der Halter kommt“ → end card („So einfach ist ParkShield“) →
paywall / registration.

- [ ] Tests: the demo makes no API call (fetch mock never called); the full flow reaches the end card;
  a demo notification response routes to `/demo/warnung`; the QR encodes `/demo`.
- [ ] Implement → `npm --prefix apps/mobile test` → PASS → commit.

### Task 11: Guided tour overlay and entry points

**Files:** create `apps/mobile/src/components/tour.tsx` (+ test); modify the demo screens,
`willkommen.tsx` (button „Demo ansehen“ on the first and the price slide), `tarif.tsx` (link „Erst
ausprobieren: Demo ansehen“).

**Interfaces:** `<TourProvider>`, `useTourTarget(id: string)` returns a ref, `<Tour steps={{ id; text }[]} onDone>`:
dimmed backdrop with a rounded cut-out around the measured target (`measureInWindow`), a pulsing ring
(`Animated.loop`, off when `AccessibilityInfo.isReduceMotionEnabled()`), a tooltip with step text,
„Weiter“ and „Tour überspringen“, `accessibilityViewIsModal`, the text announced to screen readers.

- [ ] Tests: steps advance, skip ends the tour, reduced motion renders no loop, the tooltip text is
  accessible. Implement → PASS → commit.

### Task 12: Verify, document, release

- [ ] `npm run lint && npm run typecheck && npm test` (API with the dev database), app tests and typecheck,
  E2E files touched (`signup-profile`, `welcome-letters`, `qa-blackbox`, `sprint5`, `demo-page`).
- [ ] `docs/handover.md` §82, `docs/status.md`, `AGENTS.md` §7 (gate, letter rule, counters, demo).
- [ ] Deploy to the test server, EAS Update `preview`, run the flow on a phone; production deploy and
  EAS Update `production` after the owner's go.
