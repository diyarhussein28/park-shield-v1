# Handover — single plan, app-only alerts, escalation, Sperren, UI update

**Read this first if you continue this work.** It is kept current with every commit (owner rule in
`CLAUDE.md`). The full task is [single-plan-update-prompt.md](single-plan-update-prompt.md); the owner's
answers and the design sheets are summarised below.

_Last updated: 2026-12-18 (anonymous sign-up step counters, e-mail-only sign-up, welcome letter only with a sticker order, demo with a guided tour; all on `main`, not deployed, §82). Before: 2026-12-15 (iOS 1.4.0 (15) submitted for App Review, manual release; Android 1.4.0 (18) AAB waits for the owner's upload, §79). Before: 2026-12-15 (`park-shield.de` runs `v1.0.17`: alert sound for app ≥ 1.4.0, Semgrep fix, §79). Before: 2026-12-15 (store builds 1.4.0: iOS (15) uploaded to App Store Connect, Android (18) AAB ready; production deploy and review still open, §79). Before: 2026-12-15 (paywall „Später“, subscribe reminders and our own alert sound built for 1.4.0, §79). Before: 2026-12-12 (German captions for the „So geht's“ video on `/app`, live as `v1.0.16`, §78). Before: 2026-12-12 (two videos on the website page `/app`, live as `v1.0.15`, §78). Before: 2026-12-12 (App Store Small Business Program: Apple takes 15 %, §77). Before: 2026-12-09 (store coupons implementation plan, §75e). Before: 2026-12-09 (store coupons PoC report, §75d). Before: 2026-12-09 (store coupons PoC P3 on iOS, §75c). Before: 2026-12-09 (store coupons PoC P3 on Android passed, §75b). Before: 2026-12-09 (store coupons: approach 1 approved, design updated, staging PoC next, §74). Before: 2026-12-09 (store coupons: investigation and draft architecture, nothing built, §74). Before: 2026-12-07 (new 80 × 80 look of the stock sticker in ops, live as `v1.0.13` with engine.io 6.6.13, §73). Before: 2026-12-04 (A4 print sheets with four stock stickers each in ops, live as `v1.0.12`, §71). Before: 2026-12-04 (Instagram, TikTok and Facebook links in the website footer live on `park-shield.de` as `v1.0.11`, §70; before on the test server; Android 1.2.0 (14) published on Google Play, §68). Before: 2026-12-04 (Android 1.2.0 (14) with the notification icon in Google Play review, managed publishing, §68). Before: 2026-12-03 (Android push: tap fixed on the server, notification icon for the next build, §68). Before: 2026-11-30 (release workflow after the first store release, §49). Before: 2026-11-29 (production mode of `infra/single`, §39). Before: 2026-11-29 (no captcha in production, §38). Before: 2026-11-29 (EAS Update in the app, §37; needs a new EAS build). Before: 2026-11-28 (app paywall: both buttons inside the plan card like the website; needs an EAS build). Before: 2026-11-28 (dark navy design step 2: dark title band on every other page; deployed `8527c19`). Before: 2026-11-28 (home page in the dark navy design, step 1 of 2; deployed `51f1fc2`). Before: 2026-11-27 (website explains QR + NFC with the new sticker; deployed `9e984ff`). Before: 2026-11-27 (owner sticker design in the batch print file, `layoutStockSticker`). Before: 2026-11-27 (test guide §12a: NFC sticker scenarios). Before: 2026-11-27 (test server: all test customers and their orders deleted, §27). Before: 2026-11-27 (NFC stickers deployed to the test server, `662a338`, still on demand, §27). Before: 2026-11-27 (NFC stickers Phase 5 done: stock overview, low-stock warning, lost batch; all five phases built, §27; not deployed). Before: 2026-11-27 (NFC stickers Phase 4 done: app sticker card and change-over notice, texts, shipping mail, §27; not deployed, app needs an EAS build). Before: 2026-11-27 (NFC stickers Phase 3 done: change-over from the old code to the packed stock sticker, §27; not deployed). Before: 2026-11-27 (NFC stickers Phase 2 done: write, check and lock the chip in ops, packing gate, §27; not deployed). Before: 2026-11-27 (NFC stickers Phase 1 done: in-house batches, serials, exports, „Aufkleber-Lager“, §27; not deployed). Before: 2026-11-27 (NFC sticker plan, Phase 0, `docs/nfc-sticker-plan.md`, waiting for approval; §27). Before: 2026-11-27 (NFC sticker decisions and the task prompt `docs/nfc-sticker-prompt.md`, §27). Before: 2026-11-27 (CI green again: the app's icon list got `moon`, the contract mail test the `lifetime` value). Before: 2026-11-27 (`/favicon.ico` with the current logo, deployed `8890db7`, §26). Before: 2026-11-26 (home page: four new parts after comparing a competitor site, deployed `288e6db`, §24). Before: 2026-11-26 („Bin gleich zurück“ tested on an Android phone, two app fixes, §23). Before: 2026-11-26 („Bin gleich zurück“ deployed to the test server `9618790`, §23). Before: 2026-11-26 (QA case file 1.1: expected results checked against the build, §22). Before: 2026-11-26 (scan page asked for basic auth after „Senden“: `/scanner-assets/*` opened in the Caddyfile, §21, deployed `cf1a6ca`). Before: 2026-11-26 (QA fixes deployed `7c15291`, §20). Before: 2026-11-26 (all 213 QA cases run, 5 defects fixed, §20). Before: 2026-11-26 (NFC decal spec; company block in the website footer, deployed `f743aae`, §19). Before: 2026-11-25 (first Google Play purchase works, §17). Before: 2026-11-25 (deployed `7726a04`: the app says why a plan ended, clear store purchase errors, §17). Before: 2026-11-25 (website: one logo source, pages open at the top, deployed `162ec31`, §16). Before: 2026-11-25 (deployed `1a13c01` to the test server, §15b). Before: 2026-11-25 (owner decisions on the QA findings: first lock without cooldown, paywall, receipt print/PDF, localized `<title>`, worker warn, §15b). Before: 2026-11-25 (full QA run on web, iOS, Android, e-mails and ops; fixes and open findings in §15). Before: 2026-11-24 (owner decisions on `/aktivieren`, `/antwort`, passkeys and the first code done, §14). Before: 2026-11-24 (all 4 phases done: app UI for the new code, §14). Before: 2026-11-24 (phase 3: paid 3 € new code through Stripe, refunds keep the code, Customer 360, §14). Before: 2026-11-24 (phase 2: new-code rules, 10-day cooldown, free once per year, §14). Before: 2026-11-24 (phase 1: website without sign-in, portal and checkout, §14). Before: 2026-11-24 (park-shield.de switched to the server, §13). Before: 2026-11-24 (`__Host-` cookies, Vercel dropped, §13). Before: 2026-11-24 (website e-mail change, scanner 110/112 links, trusted-contact clean-up, ops subscription source, Google Play pause, §12). Before: 2026-11-24 (Konto: change e-mail and mobile number, §11). Before: 2026-11-23 (USt-IdNr. in the e-mail footer and support replies via Webmail signatures, §10). Before: 2026-11-23 (in-app contact form and the renewal reminder fix, §9). Before: 2026-11-22 (evening). **Unified billing (RevenueCat + Stripe) and the personalised sticker are implemented** (§8, `docs/billing-unified.md`). Earlier the same day: **the seven fix prompts of 2026-11-22 are implemented, tested and pushed** (see §7): block state + unblock, Alerts screen design, German default + onboarding + sign-out, badge, website footer, unified e-mail layout + contract PDF, support@/payment@ routing. API 615 tests, app Jest 152, typecheck, lint, prettier, db:check green. Deployed to the test server with this commit; the app changes need a new EAS build._

---

## 1. Owner decisions (answers 2026-11-21, binding)

| #   | Question                                   | Decision                                                                                                       |
| --- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 1   | Trusted contacts (Notfallkontakte)         | **Remove completely** (feature, pages, data). Only the owner is escalated to (push → SMS).                    |
| 2   | Vehicles per plan                          | **One plan for one vehicle** (`limits.vehicles` = 1). A second car needs a second account for now.            |
| 3   | Existing 10 € / 15 € test subscriptions    | **All move to the single 20 € plan** (only test subscriptions exist). Note for real customers in LEGAL_REVIEW. |
| 4   | Lawyer approval date of annual renewal     | **2026-11-21** (today) → `LEGAL_REVIEW.md`.                                                                    |
| 5   | Old accounts without a phone number        | **Must complete the account** (blocking „Konto vervollständigen“, alerts are never blocked).                  |
| 6   | SMS during quiet hours                     | **Never**, not even for urgent alerts (urgent bypass is for the app push only).                               |
| 7   | Test alerts                                | **No SMS**; the 10-minute reminder push is sent.                                                               |
| 8   | Website portal `/konto/*`                  | **Update it the same way** as the app (pricing, terms, contract card, Sperren, print, notifications).          |
| 9   | Authenticity notice on the scanner page    | **„Nur echt auf park-shield.de“** (not pkshd.de). `SCANNER_BASE_URL` in production = `https://park-shield.de`. |
| 10  | Paper-clip icon in the scanner chat input  | **Remove** — chat is text only; photos only in the report form.                                                |
| 11  | Second vehicle                             | Temporarily one vehicle; may be improved later.                                                                |

## 2. Progress

Legend: ✅ done and tested · 🟡 code written, tests/UI open · ⬜ not started.

### Stage 1 — single plan, phone, contract card, Sperren, print

- ✅ Migration `20261206000000_single_plan.sql`: enum `plan_code` = `standard` only, price 2000, limits,
  all subscriptions → `standard` + `annual`, `users.free_welcome_print_used`, `decal_orders.paid_print`.
- ✅ `packages/shared/src/plans.ts`: `PlanCode = 'standard'`, `PLAN_PRICE_CENTS = 2000`,
  `ADDON_PRICES_CENTS.printShipped = 300`, `PLAN_FEATURE_COUNT = 6` (i18n keys `landing.planF1..6`).
- ✅ Legal texts in `packages/shared/src/legal-content.ts` (AGB §1/§3, privacy phone section) with
  `TODO [LEGAL REVIEW]`.
- 🟡 API: `EntitlementService` (no plan gating), billing (`plans()`, `yearPrice()` from setting
  `prices.plan_year_cents`, checkout needs verified phone → 409 `phone_required`), Stripe env
  `STRIPE_PRICE_YEARLY` / `STRIPE_PRICE_MONTHLY` (old `STRIPE_PRICE_PLUS_*`/`PREMIUM_*` removed).
- 🟡 Phone: `ChannelsService.startPhone/verifyPhone` use Twilio Lookup (mobile only) + Verify when
  `TWILIO_VERIFY_SERVICE_SID` is set, else own OTP; countries setting `owner_phone.countries` (DE+EU);
  `DELETE /v1/channels/sms` → 409 `phone_required` (change only); `GET /v1/me/profile` has `phoneVerified`.
- 🟡 Sperren: `POST /v1/vehicles/:id/tokens/revoke` (no new code), `POST /v1/vehicles/:id/tokens`
  (new code, free, 409 `code_active` while one is active, keeps the last design).
- 🟡 Print: `GET /v1/vehicles/:id/print-options`, `POST /v1/vehicles/:id/order-print` (free welcome print
  once, then ops-granted free replacements, then 3 € Stripe one-time; `order-included`/`order-replacement`
  are aliases). Setting `prices.print_shipped_cents` = 300.
- ✅ Home PDF: 80 × 80 mm with cut marks + weatherproof notice; `decal.png` (300 dpi), `decal-download.svg`.
- ✅ i18n for the website (landing.planF1..6 etc.), web `/konto/*`, pricing, help articles, contacts pages
  removed (typecheck, lint, build, i18n parity pass; not yet tested in a browser / E2E).
- ⬜ App: paywall `/tarif`, `/abo` contract card, sign-up phone step, completion gate for phone,
  Sperren dialog, „Kein aktiver Code“ state, print options screen.
- ⬜ API tests rewritten (see §4), E2E.
- ⬜ `LEGAL_REVIEW.md` (approval date 2026-11-21, §356a card, €3 print withdrawal), `docs/status.md`.

### Stage 2 — app-only alerts and escalation

- ✅ Migration `20261206000100_owner_escalation.sql`: `alerts.escalation_stage` (`none`,
  `reminder_sent`, `sms_sent`), `sms_due_at`, `sms_sent_at`, `escalation_stopped_at`,
  `escalation_stop_reason`, `resolved_at`; trusted contacts data deleted (table kept, empty).
- 🟡 Contacts module and the contact escalation chain deleted (`contacts/*`, `escalation.service.ts`).
- 🟡 `OwnerReminderService` (`notifications/owner-reminder.service.ts`): `initialTimes()` (reminder
  10 min, SMS 30 min, none for tests), `sweep()` reminder, `sweepSms()` single SMS, `stop()`; settings
  `escalation.reminder_minutes`, `escalation.sms_minutes`; worker sweeps every 5 s.
- 🟡 Stop conditions via `stopEscalation()` (`notifications/escalation.ts`): ack/reply (`AckService`),
  chat open + owner chat message (`ChatService`), resolve (`POST /v1/app/alerts/:id/resolve`).
  **Block sender → still to wire in Stage 3.** Seen does not stop.
- 🟡 `DispatchService`: alerts → `native_push` only; no e-mail; no web push; reminder push only;
  `escalateSms()` (quiet hours → suppressed, cap → suppressed `fair_use` + log); push payload
  generic text + `{ alertId, kind }`.
- 🟡 `FairUseService`: cap = `sms.monthly_cap` (20), no e-mail, `capReached` in usage.
- ⬜ Notification settings screen (app + web): push status + permission button, verified number,
  quiet hours; remove e-mail/channel order. Persistent warning „Mitteilungen sind aus. Sie erfahren
  von Warnungen erst nach 30 Minuten per SMS.“
- ⬜ Tests: no alert e-mail; payload; 10-min reminder; one SMS at 30 min; every stop condition; seen
  does not stop; sweeper recovery; cap.

### Stage 3 — block sender and chat (🟡 API done, UI open)

- 🟡 API: `HistoryService.block`, `POST /v1/app/alerts/:id/block`, `POST /v1/alerts/:id/block`,
  `ChatService.closeBlocked` (reason `blocked`, migration `20261206000200_block_sender`).
- ✅ App: „Absender blockieren“ on the alert card, detail and chat (`components/block-sender.tsx`);
  web history's existing „Absender blockieren“ now ends the chat and the escalation too.


Existing: `HistoryService` „Absender blockieren“ (`history/history.service.ts` ~line 150, uses
`scanner_blocks` by `block_ref`, phone bans, Protected Mode), `ChatService.senderBlocked`. To do: block
button on alert card / detail / chat (app) + history; on block: close chat (scanner sees „Der Chat wurde
beendet.“), `stopEscalation('blocked')`, existing abuse module only (no new identifiers, no storage).

### Stage 4 — home, vehicle photo, design refresh, scanner UI

- ✅ Scanner page redesign (`apps/web/lib/scanner/*`, select card then „Warnung senden“, ~71 KB).
- ✅ App Home (greeting, status, decal preview, no alert cards, tab badge), vehicle photo on device
  (`lib/vehicle-photo.ts`, `/fahrzeug/foto/[id]`, expo-image-picker ~58.0.10 — needs a new dev/EAS
  build), design refresh after saving (listeners + `k=` cache key). Not tried on a real device.


See §3 for the designs.

## 3. Designs to build (from the owner's reference sheets)

The original sheets were shared in chat (they show a real test account's e-mail, so they are **not**
committed to this public repo). Ask the owner for them if you need the pixels. Visual language:

- **General:** light background (very light blue-grey), white cards with soft 1 px borders and large
  radius (~16 px), soft shadow; primary blue CTAs full width, pill/rounded (~14 px), bold white text;
  secondary buttons = white with blue 1.5 px border and blue text; line illustrations in blue with a
  yellow accent; headings Plus Jakarta Sans bold; body system font; green „Active“ pills, yellow
  „1 step left“ pills, red danger cards (light red background, red border, red text).
- **Bottom tab bar (4):** Home · Alerts · Vehicles · Account; active tab blue icon + blue label, others
  grey; **Alerts tab gets an unread/open badge** (red dot/count).
- **Home:** header with bell (left, red dot when open alerts) · ParkShield logo (centre) · person icon
  (right); greeting „Hallo {Vorname}“ / „Welcome back, {first name}“; big car card (blue car
  illustration with QR on the roof, light blue rounded background) — **tap the car to pick a photo**;
  title „“{nickname}” is protected / almost protected“ + status pill; „Next step (2 of 3) · Test your
  decal“ card with blue „Test now ▶“; footer line „✓ No open alerts“. **No alert cards on Home.**
  Add: compact preview of the current QR sticker (style, headline, status) with quick actions „Ansehen/
  Testen“ and „Design bearbeiten“. Warning state: „Kein aktiver Code – Ihr Fahrzeug ist nicht
  geschützt“ + „Neuen Code erstellen“.
- **Alerts:** segmented control „Current | History (90 days)“ (blue filled active segment); cards with
  icon, type, nickname in quotes, time right, status pill (Done green, Expired grey, Test grey); urgent
  cards red border + light red background. Add „Absender blockieren“ on the card.
- **Vehicles & QR codes:** header with „+ Add vehicle“ (hide/disable: one vehicle); vehicle row with
  sticker thumbnail, nickname, plate, „Decal: active“ green pill.
- **Plan & Invoices / Subscription details:** plan card „ParkShield · Active“, contract number, renews
  on; „Change payment method“ outlined button; „Your plan includes“ list with green checks — replace
  with the single-plan list (1 vehicle, push alerts, reminder after 10 min, one SMS after 30 min, alert
  photos, anonymous chat, one free printed decal); „Invoices“ row. **Remove „Upgrade to Premium“.**
  Contract card per prompt §1.3 („Vertrag“: withdrawal part only during the period, then cancel part).
- **Account:** profile card (initials avatar, name, e-mail, customer number), list rows with chevrons
  (Your details, Plan & invoices, Data & export, Help & support, Notification settings, Language),
  red outlined „Log out“.
- **Your details / sign-up address:** labelled inputs, Germany flag select, blue „Save changes“.
- **Data & export:** Download JSON (blue) / Download PDF (outlined), red „Delete account“ card.
- **Help & support / Didn't get the alert?:** headset / phone illustrations, checklist with green ✓ and
  yellow ! rows — change „No SMS number (included in Premium)“ to „Handynummer nicht bestätigt“.
- **Onboarding (4 scenes)** „Welcome to ParkShield“, „Someone notices a problem with your car“, „You know
  at once“ (text → „per App – und per SMS, wenn Sie nicht reagieren“), „You reply, anonymously“; dots;
  blue CTA; „I already have an account“ link.
- **Create account:** steps with progress bar: 1 e-mail + 6-digit code, 2 address, **3 mobile number +
  SMS code (new, required)**, 4 plan summary (single plan, no Plus/Premium choice), 5 consent + „Zahlungs-
  pflichtig bestellen – 20 € / Jahr“ with „Secure and encrypted“ lock line.
- **Notifications (settings):** bell illustration header; rows: Mobile number (verified, masked,
  „SMS nach 30 Min ohne Reaktion“), App notifications (Active pill, device, last active, button to
  open system settings), Quiet hours (moon icon, days chips with blue checkboxes, From/To time selects,
  info line about past-midnight, „Still deliver urgent alerts“ toggle = push only, blue „Add quiet
  hours“). **Remove** Push (browser), E-mail and Order of channels rows/screens.
- **Scanner `/s/<code>` (web, plain HTML):** header logo + DE/EN segmented toggle (EN active blue);
  „Test mode“ info banner (flask icon, light blue); „What is the problem?“ H1 + subtitle; optional
  vehicle description input with car icon; 2-column grid of 6 problem cards (urgent ones light red with
  red icon; selected = red border + red check badge top-right); big blue gradient „Custom message“
  card with chat illustration and chevron; „Photos (optional)“ with two dashed upload boxes „+ Add
  photo 1/2“; „Decal looks suspicious?“ link row with shield icon; full-width blue „Send report“ with
  paper-plane icon; footer: shield „Genuine page: **park-shield.de** · ParkShield never asks for
  payment“ + „Protect your car too? park-shield.de ↗“.
- **Scanner status page:** same header + test banner; „Status of your alert“ stepper Sent → Delivered
  → Confirmed (blue filled circles with checks, grey outline for pending); info box „The vehicle owner
  has been notified.“; „Chat with the vehicle owner“ card: system bubble (light blue), owner bubble
  (grey, car avatar, „Vehicle owner · time“), own bubble (blue, right, ✓✓ read time); input „Type your
  reply…“ (**no paper clip**) + round blue send button; rules line „No phone numbers, links or e-mail
  addresses. Up to 500 characters.“ + counters „0 of 500 characters · 20 of 20 messages left“;
  outlined „+ Send another alert“; „Decal looks suspicious?“; red triangle „In real danger: 110 (police)
  or 112 (fire, ambulance).“; authenticity footer as above. **Blocked/closed chat state:** input hidden,
  grey note „Der Chat wurde beendet.“

## 4. How to test

- API: `cd apps/api && npx vitest run` (needs PostgreSQL + Valkey on 6380; see AGENTS.md §4).
  Baseline before this work: 46 files / 509 tests green.
- Build the shared packages first: `npx turbo run build --filter=@parkshield/shared --filter=@parkshield/i18n`.
- Node 24 (`/opt/node24/bin` in the cloud container).

## 4a. State of the work in the tree (if you take over now)

- **API tests** (`apps/api/src/**/*.test.ts`): being rewritten for the new rules; partially done
  (billing, sync, channels, letters, escalation.test.ts new, sms-templates, back-office, orders,
  preferences, scan). Still open at the stop: privacy, profile, routes (security registry), the
  Stage 3 block tests. Run `cd apps/api && npx vitest run`, fix until green.
- **App** (`apps/mobile`): Stage 1+2 screens partially done (abo contract card, subscription,
  profil phone step, alert detail escalation stage + „Erledigt“, vehicle Sperren + print screen
  `fahrzeug/drucken/[id].tsx`). Still open at the stop: push-off warning banner component,
  „Kein aktiver Code“ component on Home/Vehicles, notifications screen cleanup, Jest tests.
- **Not started:** Stage 3 UI (block buttons app + web history), Stage 4 app (Home without alert
  cards + tab badge, on-device vehicle photo with expo-image-picker, design refresh after
  „Design speichern“), E2E updates for phone-before-checkout / Sperren dialog / removed pages, a full
  manual run of the stack as a real user.

## 4b. Real-user run on the local stack (2026-11-21, Playwright script, 390 px)

All passed: landing shows 20 €/Jahr and no Plus/Premium → sign-up by magic link → name/address →
landline rejected („Festnetz- und Internetnummern können keine SMS empfangen“) → mobile number
verified with the SMS code → „Zahlungspflichtig bestellen – 20 € / Jahr“ → subscription `standard`,
`annual`, 365 days → `/konto/abo` shows „Vertrag widerrufen“ during the period, no Premium → one
vehicle, add form hidden → test alert → real alert: `remind_at` +10 min, `sms_due_at` +30 min, no SMS
and no e-mail at alert time → reminder stage → exactly one SMS (157 chars, GSM-7, view link) → still no
alert e-mail → „Absender blockieren“ in the history: chat `closed|blocked`, stop reason `blocked`,
scanner page shows „Der Chat wurde beendet.“ → Sperren dialog with the exact four facts → no active
code, warning shown, old code scans as inactive → „Neuen Code erstellen“ → print section: self-print
free (80 × 80 mm with cut marks), shipped „kostenlos (Willkommensdruck)“ → PDF/PNG/SVG downloads 200.

## 5. Next steps (in order)

1. Fix/rewrite the API tests for the new behaviour; add the Stage 1 and 2 tests listed in the prompt.
2. i18n texts; web portal; app screens (Stage 1 + 2 UI).
3. Stage 3, then Stage 4.
4. `LEGAL_REVIEW.md`, `docs/status.md`, `AGENTS.md` (channel matrix, plans, Stripe env) at each stage.

## 6. Open items after the code (owner / deploy)

Done on 2026-11-21/22 (deploy and real run on the test server, see `docs/status.md` §1a):

- ✅ Stripe test price 20 € / year (tax-inclusive) → `STRIPE_PRICE_YEARLY`; old `STRIPE_PRICE_PLUS_*` /
  `PREMIUM_*` removed from `server.env`.
- ✅ Twilio Verify service → `TWILIO_VERIFY_SERVICE_SID` (owners' numbers checked for real).
- ✅ Deployed `1e9bc1c` (= `e19a9e4` + a CLAUDE.md change); migrations 20261206000000/0100/0200 applied.
- ✅ EAS iOS preview build from `82d9d98` (build `74cdacab-1d7f-44a8-a0c3-985a19fef589`).
- ✅ Test guide updated (`docs/test-guide.md`), all old test customers deleted.

Still open:

1. `SCANNER_BASE_URL=https://park-shield.de` in production; 301 from `pkshd.de/s/*` if old decals exist.
2. Push on a real device: install the new build, sign in, check alert / reminder push and the „Ich
   komme“ action (Expo Go in the simulator cannot receive FCM). Vehicle photo on a device.
3. Next app build must include `b446f6b` (permission screen text: the push is generic).
   **Android push prepared 2026-11-23** (not built yet, owner's choice): Firebase Android app
   `de.parkshield.app`, `google-services.json` uploaded to EAS as the secret file variable
   `GOOGLE_SERVICES_JSON` (preview + production), `eas.json` preview builds an APK. Next:
   `npx eas-cli@latest build --platform android --profile preview` (steps in
   `apps/mobile/firebase/README.md` → „Android“). After pulling, run `npm ci` in `apps/mobile`:
   new native modules (`expo-font`, `expo-image-picker`, …) make `expo config` fail otherwise.
4. Lawyer: `LEGAL_REVIEW.md` §9 (price change, phone purpose, § 356a card, 3 € print withdrawal).
5. ~~Small follow-ups: 110/112 as tappable links on the scanner page; contact texts; clean-up
   migration~~ (done 2026-11-24, §12). Left on purpose: `alert_types.escalates`, `alerts.escalate_at` /
   `escalated_at` and `notification_rules.escalation_minutes` are still read by old code paths (privacy
   export, history); a later migration can drop them with that code.
6. Findings of the real run (2026-11-22): ~~the vehicle row „Druck oder Versand“ shows no price after
   the welcome print was used~~ (fixed 2026-11-22: it shows „3,00 € einmalig inkl. MwSt.“); ~~the
   Warnungen tab badge still counts an alert whose sender was blocked as open~~ (fixed 2026-11-22: the
   badge counts unopened alerts from the server); right-aligned free-text fields on an RTL keyboard are
   intended (P16 in `components/form.tsx`: only e-mail, codes, numbers and postcodes are forced LTR); the
   3 € paid print was not paid in the run.

## 7. Fix prompts of 2026-11-22 (`ParkShield-Fix-Prompts.md`, all seven done)

| # | What | Where |
| - | ---- | ----- |
| 1 | Block state per alert from the server (`senderBlocked`, `blockedUntil`), „Blockierung aufheben“ (`POST /v1/app/alerts/:id/unblock-sender`, audited, idempotent; chat stays closed); every card of the sender updates at once | `abuse/sender-block.service.ts`, `history.service.ts`, app `alert-card.tsx`, `alerts-store.tsx` |
| 2 | Alerts screen design (own header, blue segmented switch, tinted icon squares, pills, purple custom-message cards, block footer) | app `(tabs)/alerts.tsx`, `alert-card.tsx`, `block-sender.tsx` |
| 3 | German by default, four onboarding slides incl. 20 € / year, „Sprache“ in Konto (device + account), full sign-out back to slide 1 | app `lib/language.ts`, `willkommen.tsx`, `lib/auth.tsx` |
| 4 | Badge = unopened alerts from the server (`unseenCount`, `/unseen-count`, push `aps.badge`), opening an alert stops the reminder and the SMS (also when already queued), icon badge | `notifications/unseen.ts`, `app-alerts.service.ts`, `dispatch.service.ts` |
| 5 | Website footer like the image (2 × 2 on phones, 4 columns from 768 px, § 312k / § 356a labels) | web `components/site-chrome.tsx`, i18n `common.siteFooter` |
| 6 | One e-mail layout for every mail; contract confirmation with the PDF „Vertragsbestätigung“; sent versions in `contract_confirmations` | `mail/layout.ts`, `billing/contract-confirmation.ts` |
| 7 | Contact form → `SUPPORT_EMAIL` (reply-to customer) + customer receipt; payments → `PAYMENT_NOTIFY_EMAIL` with the letter PDF (`payment_notifications`) | `support/*`, `billing/payment-notify.*` |

Open after these:

- **Mailboxes:** create `support@park-shield.de` and `payment@park-shield.de` at Strato (EU) with a
  deletion rule for payment@ (LEGAL_REVIEW.md §11); the test server still sends support mails to
  `SUPPORT_EMAIL=contact@park-shield.de` (server.env) until that is changed.
- **App build:** a new EAS build is needed for prompts 1–4 (the server part is live).
- **Lawyer:** LEGAL_REVIEW.md §10 (contract PDF, English model withdrawal form) and §11.
- The „print-order letter“ of prompt 7 is the customer's current letter from the one generator (the
  same PDF as the admin download); a dedicated print-order letter text would be a new letter type.

## 8. Unified billing and the personalised sticker (2026-11-22, `ParkShield-Billing-and-Sticker-Prompt.md`)

Option **A** (owner OK 2026-11-22): our backend is the entitlement hub; design and API contract in
[billing-unified.md](billing-unified.md), legal questions in `LEGAL_REVIEW.md` §12.

Done (API 640+ tests, app Jest 162, typecheck, lint, prettier green):

- Migration `20261208000000_unified_billing` (provider, store ids, will_renew, refunded_at,
  sticker_value_cents, withdrawal_notice_version; `billing_webhook_events`; order snapshot).
- RevenueCat: adapter + fake (`providers/revenuecat.ts`), webhook `POST /v1/webhooks/revenuecat`
  (Authorization secret, event ids once, outbox topic `store.sync`), `StoreSyncService` (REST
  subscriber is the truth; contract mail + payment@ once per new subscription; renewals → payment@
  only; refunds cancel unpersonalised orders), `POST /v1/billing/store/prepare|sync`, unified status in
  `GET /v1/billing/subscription`, user id in `GET /v1/me`.
- Stripe: durable event dedupe, `payment_intent.succeeded` and `charge.refunded`; subscription
  description with the price breakdown; 3 € print creates a Stripe customer for store subscribers.
- Part B: vehicle label 2–20 chars + bad-word filter, printed on every design; print confirmation step
  (app + web) with frozen `design_snapshot`; welcome print CTA + push reminders after 1 and 3 days;
  B4 refund formula (whole days, sticker 3 € after personalisation) with the breakdown in the refund
  mail; store subscriptions never run our refund logic.
- App: `react-native-purchases` (needs a new EAS build), paywall with store price, restore purchases,
  store manage/refund routes. Web: checkout breakdown + notice, store subscriber views, print step,
  Datenschutz (RevenueCat) and Widerrufsbelehrung `2026-11-28`.

Still open (owner accounts):

1. ✅ 2026-11-22: RevenueCat webhook → `https://test.park-shield.de/v1/webhooks/revenuecat` (test event
   received and stored), `REVENUECAT_WEBHOOK_AUTH` and the v1 `REVENUECAT_SECRET_KEY` in `server.env`
   (REST call verified). Still open: App Store / Play apps in RevenueCat (P8 key, product), offering.
2. ✅ 2026-11-22: EAS env `preview` has `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `…_ANDROID_KEY` = the
   RevenueCat **Test Store** public key (sandbox purchases without the stores; the API accepts
   `TEST_STORE` only on test environments). Offering `default` (current) has the Test Store `yearly`
   package. Replace both with the `appl_…` / `goog_…` keys once the store apps exist.
   ✅ 2026-11-23 App Store Connect: app „ParkShield“ (`de.parkshield.app`, SKU `parkshield-ios`,
   German), subscription group `ParkShield`, auto-renewable `parkshield_yearly` (1 year, Germany only,
   **19,99 €** — owner decision, 20,00 € is no App Store price point; the web stays 20,00 €), German
   display name „ParkShield Jahresabo“. Still open there: P8 in-app purchase key → RevenueCat iOS app,
   review screenshot of the paywall (needed when the first version is submitted).
   ✅ 2026-11-23 RevenueCat: iOS app „ParkShield iOS“ (P8 key uploaded by the owner), product
   `parkshield_yearly` attached to `parkshield_pro` and to the `$rc_annual` package of offering
   `default` (next to the Test Store `yearly`). EAS `preview`: `EXPO_PUBLIC_REVENUECAT_IOS_KEY` = the
   `appl_…` key (Apple sandbox purchases; needs a Sandbox Tester); Android still the Test Store key.
   App Store Connect / Play Console: the yearly subscription product (20,00 € or 19,99 €), sandbox
   tester, Play internal test track; EAS env `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `…_ANDROID_KEY`, new
   development build (Expo Go cannot buy).
3. Stripe test webhook: add `payment_intent.succeeded` and `charge.refunded` to the endpoint's events.
4. Lawyer: `LEGAL_REVIEW.md` §12.
5. ✅ 2026-11-23 First real Apple sandbox purchase (iPhone, `appl_` key): stayed „pending“ because the
   RevenueCat REST API reports `store: "app_store"` in lower case; fixed in `6f2f019` (case-insensitive
   `storeProvider()`), deployed; subscription active, contract confirmation and payment@ sent once.
   App paywall: store price (19,99 €) everywhere and a store-specific pending text (`6d0d84b`, needs a
   new EAS build). Onboarding slide: ✅ 2026-11-23 owner decision: the app shows the store price „19,99 €“ (`STORE_PLAN_PRICE_CENTS`, also the paywall default before the store price loads); the web stays 20,00 €.
6. ✅ 2026-11-23 Logo: e-mails and the contract PDF use the app's mark (shield with the QR finder
   pattern, `LogoMark`), not the old star shield. E-mail files `apps/web/public/email/parkshield-logo.png`
   (footer) and `parkshield-logo-tile.png` (white tile for the blue header); the old
   `parkshield-shield.png` now holds the new mark too, so mails already sent show it. They are served
   from `park-shield.de` (Vercel until the switch-over, then our server, §13): deploy after changing them. Dark mode in mail apps
   stays as it is (owner, 2026-11-23).
7. ✅ 2026-11-23 Store price in the contract confirmation: store subscriptions keep the price the store
   charged (`subscriptions.store_price_cents`, from RevenueCat `subscriptions[].price`, fallback setting
   `prices.store_year_cents` = 1999). E-mail, PDF and payment@ show 19,99 € for App Store purchases;
   the web stays 20,00 €.
8. ✅ 2026-11-23 Contract confirmation redesign (owner prompt with reference screenshots): shared e-mail
   blocks in `mail/layout.ts` (success badge, details table, info cards, help row, footer with
   Impressum and support e-mail) usable by every template (`badge`, `blocks` in `mail/templates.ts`);
   icons in `mail/icons.ts`, PNGs from `node --import tsx scripts/email-assets.ts` into
   `apps/web/public/email/`. New contract e-mail (summary table, provider card, documents, term and
   withdrawal, declaration, „Abo verwalten“ → `/konto/abo`). New PDF: page 1 contract at a glance (with
   customer and provider), page 2 legal information, appendix A AGB and B Widerrufsbelehrung + full
   statutory model form; Plus Jakarta Sans headings (`apps/api/assets/fonts`, copied in the Dockerfile).
   Contract start = first purchase; sandbox dates with time. Open legal points: `LEGAL_REVIEW.md` §13.
9. ✅ 2026-11-23 E-mail images (logo, icons) showed as empty boxes in Yahoo Mail: the server accepted
   TLS 1.3 only and Yahoo's image proxy connects with TLS 1.2. Caddy (test stack and the production
   template) now allows TLS 1.2 with forward-secret AEAD suites only, plus TLS 1.3; the ops subdomain
   stays TLS 1.3 only. Owner decision; docs/02-architecture.md and docs/security/asvs-l2.md updated.
10. 2026-11-23 Google Play: app „ParkShield“ (`de.parkshield.app`, default language German, free app,
    declarations accepted by the owner) created in the owner's **personal** Play developer account.
    Google Cloud project `parkshield-play` (same Google account): Play Android Developer API, Play
    Developer Reporting API and Pub/Sub enabled; service account
    `revenuecat@parkshield-play.iam.gserviceaccount.com` (Pub/Sub Admin, Monitoring Viewer) invited in
    Play Console with view app information, view financial data and manage orders and subscriptions.
    RevenueCat: app „ParkShield Android“ (`de.parkshield.app`); EAS `preview`
    `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` = its `goog_…` key (Android no longer uses the Test Store).
    EAS profile `play-internal` (preview env + test API, app bundle, store distribution, EAS-made
    upload keystore) builds the AAB for the first manual upload to the internal test track.
    ✅ 2026-11-24: payments profile (organisation, bank verification pending), first bundle
    (versionCode 4, `play-internal`) uploaded and saved as an internal-testing **draft**; subscription
    `parkshield_yearly`, base plan `yearly` (auto-renewing, yearly, 14-day grace, Germany only,
    **19,99 €** incl. 19 % VAT) active; RevenueCat: service-account JSON uploaded by the owner, product
    `parkshield_yearly:yearly` imported, attached to `parkshield_pro` and to the `$rc_annual` package of
    `default`; Google developer notifications connected (topic
    `projects/parkshield-play/topics/Play-Store-Notifications`, set in Play Console → Monetization
    setup); test server `APP_ANDROID_PACKAGE` / `APP_ANDROID_SHA256` (Play App Signing key) set,
    `/.well-known/assetlinks.json` serves it. Android manifest fix: `apps/mobile/firebase.json` (FCM
    default channel = expo-notifications `alerts`).
    ✅ 2026-11-24 iOS: RevenueCat now has the App Store Connect API key (owner, „Valid credentials“);
    the iOS product moved from „Could not check“ to „Missing Metadata“. Added the German localization
    of the subscription group („ParkShield“, app name). Review screenshot of the paywall (1290 × 2796) uploaded
    on `parkshield_yearly`; RevenueCat shows the iOS product as „Ready to Submit“ (it goes to review with
    the first app version). Apple server notifications:
    ✅ RevenueCat „Apply in App Store Connect“ set the production and sandbox URLs (App Information).
    ✅ 2026-11-24: internal testers = e-mail list „ParkShield intern“ (2 owner accounts; the earlier
    48-tester list was deleted on the owner's request); release 4 (1.0.0) published to internal testers (opt-in link
    `https://play.google.com/apps/internaltest/4700661487824769350`, temporary name until review).
    RevenueCat Android: „Valid credentials“ (all three checks), Google test notification received.
    ✅ 2026-11-24 bug fixed (`d985aad`, deployed): one Apple sandbox ID bought on account A, then
    on account B; RevenueCat transferred the purchase (TRANSFER), B's insert hit A's unique
    (provider, original transaction) key and the app showed „activating takes a moment longer“
    forever. `StoreSyncService.sync` now ends A's rows (id marked `#moved:<row>`) and creates B's
    contract. Test: `store.test.ts` „a store purchase moved to another of our accounts“.
    ✅ 2026-11-25: license testing (Play Console → Manage account → Play apps settings → License
    testing) uses the list „ParkShield intern“ (response RESPOND_NORMALLY): its accounts buy for free.
    Open: closed
    test track for the 12-testers/14-days rule (needs the store listing and the App content forms). Play's subscription „Pause“ is on by default (Monetization
    setup); the backend handles it since 2026-11-24 (§12). A personal
    account must run a closed test (12 testers, 14 days) before production.

## 9. In-app contact form and the hourly renewal reminder (2026-11-23)

- **Bug fixed (`4b38d56`):** a tester got the same „Vertragsverlängerung“ reminder 7 times and then
  every hour. Cause: an App Store **sandbox** subscription, whose „year“ is one hour and renews all
  day; each renewal moved `current_period_end` into the 30-day window again, and the hourly
  `renewals` job mailed again. `RenewalsService.remind()` now only reminds when the period is longer
  than the reminder window (`renewal.reminder_days`). Test: `apps/api/src/billing/renewals.test.ts`.
  Deployed to the test server 2026-11-23 (`88e073f`).
- **In-app contact (`POST /v1/app/support/contact`):** app session (bearer, so no captcha), free
  subject (3–120), reply address pre-filled with the account's and editable, message (10–5000).
  Limits `support.ip`, `support.email` per account and per reply address. Goes through the support
  desk (`SUPPORT_PROVIDER=email` → `SUPPORT_EMAIL`, default support@park-shield.de) in the shared
  e-mail layout with reply-to = the customer, customer and contract number, „Betreff“ line; the
  customer gets `support_received`. Tests: `apps/api/src/support/support.test.ts`.
- **App „Hilfe“ (`apps/mobile/src/app/hilfe.tsx`):** two buttons — „Hilfe-Center und FAQ öffnen“
  (in-app browser, always `https://park-shield.de/hilfe`, `WEBSITE_URL` in `lib/config.ts`) and
  „Kontakt aufnehmen“ (API live on the test server since `88e073f`; form on the same screen with validation, loading state, error banner,
  confirmation with the case number, privacy note + link). Texts in `lib/i18n.ts` (DE/EN). iOS
  EAS build `preview` from `356ae17` finished 2026-11-23 (build `e0bde081`, internal distribution);
  the Android `play-internal` build from `afa22be` includes it too. Test: `src/__tests__/help-screen.test.tsx`.

## 10. Support replies by hand and the USt-IdNr. in the e-mail footer (2026-11-23)

- **Replies to customers** are written by hand in Strato Webmail (no ops inbox, no Zammad for now).
  The shared e-mail layout (`mail/layout.ts`, `replyable: true`) is stored there as two signatures,
  „ParkShield DE“ and „ParkShield EN“, placed above the quoted text; DE is the default for new mails
  and replies on contact@ and on the webmaster mailbox. Webmail „Nachrichtenformat“ is **HTML**
  (with „HTML und Text“ a reply to a plain-text mail, e.g. from mail.de, dropped to plain text).
  Images load from `https://park-shield.de/email/…`, so those files must stay on the website. After a
  layout or company-data change, re-render the body of `renderLayout` and paste it via the
  signature editor's „Quellcode“ button.
- **Footer:** every system e-mail now ends the address line with „USt-IdNr. DE454570643“ (EN „VAT ID
  …“) when the company profile has a VAT ID (`MailFrame.company.vatId`, from ops → Einstellungen →
  Unternehmen, default `COMPANY.vatId`). Test: `apps/api/src/mail/templates.test.ts`. Not deployed
  to the test server yet.

## 11. Change e-mail and mobile number in the app (2026-11-24)

Konto tab → new group „Anmeldung & Kontakt“ with two rows (current e-mail, masked number, „Ändern“).

- **E-mail** (`apps/mobile/src/app/email-aendern.tsx`, API `apps/api/src/profile/email-change.service.ts`):
  `POST /v1/me/email/change {email}` → 6-digit code by e-mail (`email_change_code`) to the **new** address;
  `POST /v1/me/email/change/verify {code}` → `users.email` replaced in place (+ `email_verified_at`, any
  `contact_channels` e-mail row, unused sign-in links spent), audit `user.email_changed` without any
  address, outbox `billing.customer_email` (worker → `BillingService.syncCustomerEmail` → Stripe
  `customers.update(email)`), security notice `email_changed` to the **old** address (new one masked);
  `DELETE /v1/me/email/change` cancels. Nothing in PostgreSQL before the code: the pending change is in
  Valkey (`email:change:<userId>`, 15 min, HMAC of the code, 5 tries). `email_taken` (409) is checked
  at start and again in the transaction; limits `email_change.user` / `.email` (5/h) and `.verify`
  (15/h).
- **Mobile number** (`apps/mobile/src/app/nummer-aendern.tsx`): reuses `/v1/channels/phone` (SMS only,
  Twilio Verify / own code), now with an explicit consent checkbox (Art. 6(1)(a)) in the app. The code
  is valid 15 min (was 10); the old number stays linked until the code is confirmed, then the row is
  replaced (`address_enc`, new `address_bidx`, `verified_at`/`opted_in_at` = now) and the audit log gets
  `user.phone_changed` (`user.phone_added` for the first number), never the number.
- Tests: `apps/api/src/profile/contact-change.test.ts` (6). API profile/channels/billing/auth/mail/ops/
  worker green, app Jest 166 green. **Not deployed yet; the app needs a new EAS build.** Open: lawyer
  check of the consent wording (`TODO [LEGAL REVIEW]` in `nummer-aendern.tsx`).

## 12. Open code items of 2026-11-24 (owner: „make all of them and test“)

- **Website: change the e-mail address** (`apps/web/components/email-change.tsx` on `/konto/abo`): the
  same API and flow as the app (§11): code to the new address, confirmed on the page, notice to the
  old one. E2E `e2e/tests/account-contact.spec.ts`.
- **Scanner page: 110 and 112 are `tel:` links** in the danger line (`render.ts` `telLinks`,
  `client.ts` `telText` keeps them after the DE/EN switch). E2E in the same file.
- **Trusted contacts, last remains:** migration `20261210000000_drop_trusted_contacts` (table, delivery
  columns, `alerts.escalation_step`, `escalation_enabled` on users and vehicles, `acknowledged_by` =
  `owner` only; metrics views: the last funnel step / a quarter of the protection score is now the
  verified mobile number, column `verified_phone`). Code: break-glass targets, Customer 360, Zammad
  summary, GDPR export, chaos drill; texts on the scanner, reply pages and ops reworded or removed; the
  ops alert-type switch „Eskaliert an Notfallkontakt“ (no effect any more) is gone.
- **Ops: where a subscription was bought:** Customer 360 shows the source (Website/Stripe, App Store,
  Google Play), the unified status, „verlängert sich nicht“ and the store price; the refund link is only
  offered for Stripe, the refund page explains that Apple/Google refund store purchases (the API already
  refused them, now with a German error text). Zammad summary shows the source too.
- **Google Play „Pause“:** migration `20261210000100_store_pause`, see AGENTS.md §7. Website and app
  show „Ihr Abo ist bei Google Play pausiert“ with „In Google Play fortsetzen“ instead of the paywall.
  Tests: `store.test.ts` (pause → 409 → resume, same contract, one confirmation), app
  `portal-screens.test.tsx`.
- Tests (2026-11-24, cloud container): API 656, app Jest 167, i18n/ui/shared, typecheck, lint,
  `db:check` green; E2E 128 tests: all green after fixing `sprint10.spec.ts`, which still expected the
  old per-started-day refund (19,95 €) instead of the whole-day rule of 2026-11-22 (20,00 € same day).
- Not deployed yet; the app part needs a new EAS build.

## 13. `__Host-` cookies and dropping Vercel (2026-11-24)

- **Cookies** (`apps/api/src/auth/cookies.ts`, test `cookies.test.ts`): with `NODE_ENV=production` and an
  `https://` `WEB_BASE_URL` (ops: `OPS_BASE_URL`) the session and CSRF cookies are `__Host-ps_session` /
  `__Host-ps_csrf` (ops `__Host-ps_ops_*`); the guards and the support form read only those, sign-in
  clears an old plain cookie, the web and ops clients prefer the prefixed CSRF cookie. CI and local dev
  (http://localhost) keep the plain names. The test server switches with its next deploy: everyone is
  signed out once (website and ops; the app uses bearer tokens and is not affected).
- **Vercel dropped:** `.vercelignore`, the `VERCEL` build switch and env entry are gone (`next build`
  always makes the standalone output). The Caddyfile has a public block `{$PUBLIC_DOMAIN}` that serves
  only the public pages and the e-mail images on `park-shield.de` until go-live. **Owner steps** (in this
  order, `infra/single/README.md`): `PUBLIC_DOMAIN=park-shield.de` in the server `.env` + deploy +
  recreate caddy → DNS of `park-shield.de` and `www` at Strato to the server IP (MX/SPF/DMARC/Mailjet
  untouched) → check pages, `/email/*` and a test e-mail → delete the Vercel project.
- Not validated with a Caddy binary in the cloud container (download blocked): run
  `docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile` on the server after the deploy.
- **Switch-over done 2026-11-24:** `PUBLIC_DOMAIN=park-shield.de` in the server `.env` (backup
  `.env.bak-20261124-160200`), `5925c7a` deployed (migrations `20261210000000`, `…0100` applied), `caddy
  validate` → „Valid configuration“. Strato: A `park-shield.de` 216.198.79.1 (Vercel) → the server IP,
  CNAME `www` Vercel → `park-shield.de.` (TTL 150 s; no AAAA; MX, SPF, DMARC, Mailjet untouched and checked).
  Let's Encrypt certificates for both names issued; `/`, `/impressum`, `/datenschutz`, all 24 `/email/*`
  images and `/.well-known/assetlinks.json` answer 200, `www` → 301, `X-Robots-Tag: noindex`.
  `apple-app-site-association` is empty (`APP_IOS_TEAM_ID` / `APP_IOS_BUNDLE_ID` not set on the server;
  Vercel served no file at all). Test e-mail in the real layout (all images from `park-shield.de`)
  sent via Mailjet and checked by the owner: logo shows. Still open: delete the Vercel project (owner
  wants to wait).


## 14. App first, paid new code, 10-day cooldown (2026-11-24)

The owner's task, agreed in chat on 2026-11-24, in four phases; after each phase: tests green, docs,
commit and push, then stop and report to the owner (in Arabic) before the next one.

**Decisions (binding):** app first (sign-up, sign-in, portal, billing in `apps/mobile`); subscription
billing unchanged (do not remove Stripe or unified billing); „Sperren“ always free and immediate, no new
code; **new code free once per subscription year after a „Sperren“** (digital: code + self-print); else
**3 € = new code + printed and shipped sticker, Stripe only** (physical product; never IAP); price =
`prices.print_shipped_cents` unless there is a strong reason for its own setting (ask first); **cooldown
10 days per vehicle** counted from the last issued code (incl. the first), setting
`codes.reissue_cooldown_days`; ops override with its own permission + audit; eligibility checked before
the Stripe page; after payment the code is always issued; `charge.refunded` never revokes the code;
audit `qr_code.replaced`; e-mail stays Mailjet.

### Phase 1 — website (done 2026-11-24)

- `/anmelden`, `/anmelden/link`, `/konto/*` and their components (`konto-shell`, `konto-access`,
  `email-change`, `phone-setup`) deleted; `next.config.ts` redirects them (308) to the new page **`/app`**
  (`apps/web/app/app/page.tsx` + `app-account.tsx`, texts `appPage.*` in `packages/i18n`): what the app
  does, store buttons from `APP_STORE_URL` / `PLAY_STORE_URL` (https on apps.apple.com /
  play.google.com only; empty = „Die App erscheint in Kürze …“), links to `/kuendigen`, `/widerrufen`,
  `/hilfe`. Header button „Zur App“, landing CTAs, help-article actions, contact form, deletion-cancel
  page and the alert deep-link fallback point to `/app` (or the help article).
- `/app/anmelden` no longer offers a browser sign-in. API: every magic link (also ops „Anmeldelink
  senden“) is `/app/anmelden#t=…`; e-mail buttons that pointed to `/konto/*` and the welcome letter's
  portal URL now say `/app`. Website checkout return URLs stay (they redirect to `/app`). No endpoint was
  removed.
- Caddyfile public block: `/app` added. `.env.example`: `APP_STORE_URL`, `PLAY_STORE_URL` (set them in
  `server.env` once the apps are in the stores).
- E2E rewritten on the owner API as the app calls it (`appOwner`, `payPlan`, `addVehicle`,
  `ownerWithActiveDecal` returns `{ url, headers, vehicleId, … }`); new test „app first“ in
  `sprint2.spec.ts`; the a11y sweep checks `/app` instead of the portal pages.
- **Open owner questions:** `/aktivieren` (pre-printed partner decals: the page needs a web sign-in;
  claim works only via `POST /v1/vehicles/:id/claim` until the app has a claim screen — keep, move into
  the app, or delete?), `/antwort` (old e-mail reply page, nothing links to it — delete?), passkeys for
  owners (were added on the website portal — drop?).

### Phase 2 — new-code rules in the API (done 2026-11-24)

- Migration `20261211000000_code_issuances`: enum `code_issue_kind` (`legacy`, `initial`, `free`, `paid`,
  `ops_override`, `ops_reissue`, `resubscribe`, `partner_claim`) and table `code_issuances` (vehicle,
  user, token, kind, subscription, `subscription_year_start`, unique `stripe_ref`, `issued_at`); every
  existing code backfilled as `legacy`. New permission `codes.override_cooldown` (role admin).
- Settings `codes.reissue_cooldown_days` (10) and `codes.free_reissues_per_year` (1), labels in ops.
- `apps/api/src/vehicles/code-rules.ts`: `CodeRulesService.eligibility()` is the one decision (newest
  code of the vehicle from the ledger and `qr_tokens.assigned_at`; free codes counted per subscription
  and subscription year = first purchase + whole years), `recordIssuance()`, `auditCodeReplaced()`
  (`qr_code.replaced`), `lockCodes()` (advisory lock per account). Every issuing path records its row:
  vehicle creation, free new code, ops reissue (abuse centre), re-subscription, partner claim, override.
- Owner API: `GET /v1/vehicles/:id/new-code` → `freeAvailable`, `paidAvailable`, `nextEligibleAt`,
  `lastIssuedAt`, `cooldownDays`, `priceCents` (= `prices.print_shipped_cents`), `freePerYear`,
  `freeUsed`, `hasActiveCode`, `reason` (`subscription_required` | `cooldown` | `code_active` |
  `free_used` | null). `POST /v1/vehicles/:id/tokens` (free code): 409 `code_cooldown`
  (+ `nextEligibleAt`, `cooldownDays`), 409 `code_active`, 402 `payment_required` (+ `priceCents`).
- Ops API: `POST /ops/v1/vehicles/:id/new-code` `{ reason }` (`codes.override_cooldown`): revokes the
  active code, issues a free one with the same design, records `ops_override`, audits with the reason.
  **No button in the ops app yet** (comes with the Customer 360 work of phase 3).
- Tests: `vehicles/code-rules.test.ts` (8: year start, first code starts the cooldown, exact boundary,
  free once per year → 402 → yearly reset, settings, race, no subscription, override + permission);
  `scan.test.ts` and E2E `sprint4.spec.ts` age the first code before the free new code. API 667 green,
  `db:check` green.
- **Note for phase 4:** the current app sends `POST …/tokens` and only knows `code_active`; until the
  new screen exists it shows a generic error for `code_cooldown` / `payment_required`.

### Phase 3 — paid 3 € flow (Stripe) (done 2026-11-24)

- Migration `20261211000100_paid_new_code`: `decal_orders.new_code`, `code_issuances.refunded_at`.
- `POST /v1/vehicles/:id/new-code/order` `{ address, personalizationConfirmed: true, appReturn? }`
  (`OrdersService.orderNewCode`): eligibility checked first (409 `code_cooldown` + `nextEligibleAt`,
  no order, no payment page), label check (422), design + label frozen (`design_snapshot`), order
  `pending_payment` with `paid_print` + `new_code`, Stripe one-time payment (metadata `orderId`,
  `kind: new_code`), returns `{ id, url, priceCents }`. App return as for the 3 € print (`to=order`);
  website fallback `/app?order=paid`.
- Payment (`OrdersService.markPaid`, called for `checkout.session.completed` and
  `payment_intent.succeeded`): in the same transaction as `pending_payment → paid` the active code is
  revoked, a new one with the frozen design is issued and becomes the order's item (the printer prints
  the new code), ledger row `paid` with `stripe_ref = order:<id>` (unique), audit `qr_code.replaced`.
  Always issued once paid; a second event for the same payment changes nothing.
- `charge.refunded` (`BillingService.onChargeRefunded`): the code is **never** revoked; the ledger row
  gets `refunded_at` and the audit entry `qr_code.payment_refunded` (`codeKept: true`), once.
- Ops Customer 360: per vehicle „Ausgestellte Codes“ (kind, date, code hint, „erstattet am …, Code
  bleibt aktiv“), orders marked „Neuer Code“, and for `codes.override_cooldown` the form „Neuen Code
  trotz Wartezeit ausstellen“ with a reason (`override-code.tsx`).
- Tests: API `orders/new-code-order.test.ts` (5: refused in the cooldown before any payment, active code
  replaced with the frozen design and printed, after „Sperren“ with the free code used, one code per
  payment also for repeated events and after an override in between, refund keeps the code); E2E
  `new-code.spec.ts` (fake Stripe page, Customer 360 history, override, support without the button).
- Legal questions: `LEGAL_REVIEW.md` §14 (withdrawal for the bundle, § 356 Abs. 5, AGB text).

### Phase 4 — app UI (done 2026-11-24)

- `src/components/new-code.tsx`: `useNewCodeOptions()` (`GET /v1/vehicles/:id/new-code`, on focus and
  whenever the vehicle's code changes) and `NewCodeActions`: „Neuen Code erstellen (kostenlos)“ when
  `freeAvailable`; „Neuer Code + gedruckter Aufkleber (3 €)“ when `paidAvailable` (opens the paid
  screen); within the cooldown the buttons are off and „Ein neuer Code ist ab dem {date} möglich.“
  (Europe/Berlin, `newCodeDate()` in `lib/portal.ts`); always „Ein neuer Code ist höchstens alle {days}
  Tage möglich.“; texts for `code_active`, `free_used`, `subscription_required`.
- „Kein aktiver Code“ (`no-code.tsx`, on Start, Fahrzeuge, the vehicle and the print screen) uses it;
  the vehicle screen has a card „Neuer Code“ while a code is active; the „Sperren“ dialog says „einmal pro
  Vertragsjahr kostenlos, höchstens alle {days} Tage“.
- New screen `src/app/fahrzeug/neuer-code/[id].tsx`: price chip, what happens, preview, label and
  design („Design ändern“), personalisation notice, address (prefilled from `print-options`), „3 €
  bezahlen und zusenden“ → `POST …/new-code/order` with `appReturn` → Stripe's page in the app
  (`payInApp`) → waits for the webhook (the vehicle's code changes, `waitForNewCode`) → the new QR code
  with „Drucken“ and the PDF; „Zahlung wird noch bestätigt“ if it takes longer; the wait date instead of
  the form inside the cooldown.
- „Tarif und Rechnungen“ (`abo.tsx`): „Einmalige Käufe“ lists the paid 3 € orders („Neuer Code +
  gedruckter Aufkleber“ / „Gedruckter Aufkleber“, date, price, „erstattet“). API: `GET /v1/orders`
  now returns `totalCents`, `paidPrint`, `newCode`.
- `shortEuro()` moved to `lib/portal.ts`. Texts in `src/lib/i18n.ts` (de + en).
- Tests: app Jest 174 (7 new in `portal-screens.test.tsx`: texts, active code, cooldown date in German
  time, free used, paid flow through Stripe to the new code, paid screen inside the cooldown, purchases
  list); typecheck green. Note: `npx expo lint` adds a `lint` script to `package.json` when it runs —
  do not commit that; the pre-existing lint errors (`_layout.tsx` font `require`, test mocks) are
  unchanged.
- **Needed to reach testers:** deploy the API (migrations `20261211000000`, `…0100`) and a new EAS build
  of the app.

**All four phases are done.**

### Owner decisions on the open points (2026-11-24, done the same day)

1. **`/aktivieren`**: no pre-printed decals were handed out (test only). The website page and
   `lib/pending-claim.ts` are deleted; `/aktivieren` → 308 `/app`. The scanner page of an unclaimed
   decal links „Aufkleber einrichten“ to `/app/aktivieren#c=<code>` (Universal Link in the AASA file,
   Android App Link through the `/app` path prefix); without the app that web page offers
   `parkshield://aktivieren#c=…`. The set-up itself is the app screen `src/app/aktivieren.tsx`
   (code check, partner, plan/vehicle first, choose the vehicle, claim); `src/app/app/aktivieren.tsx`
   receives the link. Texts `claim.*` no longer say „Plus“.
2. **`/antwort`**: page deleted, 308 `/app`; `AckService.links()` and `Message.links` removed. The reply
   token and `POST /v1/ack` stay (the view page `/v/<token>` uses them).
3. **Passkeys**: no website UI (gone with the portal; the web `Me` type no longer has `passkeys`); the
   passkey API stays for the app.
4. **First code**: issued at once with the vehicle, never waits; the 10 days for every later new code
   (free or paid) count from it. That is the behaviour since phase 2; a test now states it
   (`code-rules.test.ts`). Note: deleting the vehicle and adding it again gives a new first code at once
   (one vehicle per account) — an owner who wants to close that loophole must decide it.

Tests: API 673, app Jest 177, E2E 118 green (12 skipped as before).

## 15. Full QA run (2026-11-25)

Local stack with fake providers (`.claude/launch.json` config `stack`), app in Expo Go on the iOS
simulator (iPhone 15 Pro) and the Android emulator (Pixel 9). Automated: API 673, E2E 120 (10 desktop-only
skips), app Jest 177, typecheck and lint green. By hand: website (all public pages DE/EN at 1280 and
320 px, axe, redirects), scanner (moderation, alert, live status, locked code), app sign-up end to end on
both platforms (validation, landline rejected, national number normalised, AT address, consent gate,
fake checkout incl. cancel), alert detail and replies, Sperren and cooldown, language switch, plan,
cancellation in the app and on `/kuendigen` (wrong plate → `needs_review`, right plate → `scheduled`),
e-mails light/dark, ops pages for all roles and the audit trail.

Fixed in this commit:
- App alert detail showed the planned reminder/SMS after opening, because the detail loaded in parallel
  with `POST /seen`; it now reloads after `/seen` (`app/alerts/[id].tsx`).
- „Gekauft auf park-shield.de“ / „Website (Stripe)“ for Stripe purchases (they come from the app since
  2026-11-24): now „Direkt bei ParkShield bezahlt (Stripe)“ in the app, e-mail, contract PDF and ops.
- App Plan screen told users to add passkeys on the website (removed 2026-11-24): the card now only
  appears when passkeys exist, to remove them.
- E-mail details table split words on phones (`overflow-wrap:anywhere`, e.g. „personalisierte|r“): words
  now wrap at spaces only; e-mail addresses and links may break after `@ . / _` (`<wbr>`).

Open findings (not changed, need a decision or a dev build):
- Android: after the Stripe page the browser tab does not return to the app by itself (Expo Go,
  `exp://`); verify with a development build (`parkshield://`). Locally the fake checkout also needs
  `adb reverse tcp:3000 tcp:3000` because its URL is `localhost`.
- ~~Lock within 10 days of the first code: the car stays unprotected until the cooldown ends~~ (done
  2026-11-25, §15b: the first lock is an exception).
- ~~Paywall: layout jump when ticking the consent box; box toggles while the checkout loads~~ (done, §15b).
- „Ich komme“ shows the chip „Erledigt“ although „Erledigt“ is also a separate button.
- ~~App cancellation receipt without a print/save button~~ (done, §15b).
- ~~Website `<title>` stays German on EN pages~~ (done, §15b).
- Ops pages without permission still show filters / „Noch keine …“ next to „Dafür fehlt Ihnen die
  Berechtigung“.
- ~~Worker logs `payment.notify_attachment … letter not available yet` as ERROR~~ (done, §15b: `warn`).


### 15a. Price 19,99 € everywhere (owner decision 2026-11-25)

`PLAN_PRICE_CENTS` and the setting `prices.plan_year_cents` are 1999; all texts (landing, help, AGB,
paywall), tests and docs say 19,99 €. New safety check: the Stripe subscription checkout reads the
`STRIPE_PRICE_YEARLY` price once and answers 503 `price_mismatch` (logged as error) when its amount differs
from the displayed price, instead of charging 20,00 € while showing 19,99 €
(`StripePayments.assertPrice`, test `providers/stripe-payments.test.ts`). **Test server done 2026-11-25:** price
`price_1UfUvLFjhnZQE717fgQNDj4f` (EUR 19.99, yearly, inclusive) in `STRIPE_PRICE_YEARLY` (backup
`server.env.bak-20261125-price`), deployed `674c6e9`. **Open:** the same price in live mode before go-live. Existing test subscriptions
keep their 20 € price until they are changed in Stripe.

### 15b. Owner decisions on the QA findings (2026-11-25)

Work on the branch `claude/gifted-heisenberg-pmqvj7` (owner: push only after the E2E tests pass, not
straight to `main`).

- **First lock is an exception to the 10-day wait** (`vehicles/code-rules.ts`): while a vehicle has had
  exactly one code and that code is locked, the cooldown does not apply — the free new code (once per
  subscription year) and the 3 € route are available at once. `GET /v1/vehicles/:id/new-code` also
  returns `firstLock`. Every later new code waits 10 days from the newest code as before. The 3 €
  replacement of an *active* first code still waits. Tests: `code-rules.test.ts`, E2E `sprint4.spec.ts`.
- **Paywall** (`components/subscription.tsx`): the „Bitte bestätigen …“ hint keeps its space once the box
  is ticked (invisible and hidden from screen readers), so the pay button no longer jumps; while the
  checkout runs the consent box, the sticker choice and the promo field are locked (`Check` and `Choice`
  got a `disabled` prop in `components/form.tsx`).
- **Receipt** of a cancellation and a withdrawal in the app: „Seite drucken“ (system print dialog) and
  „Als PDF sichern“ (share sheet), built on the device from the receipt lines (`lib/receipt.ts`,
  `components/receipt.tsx`, `expo-print` + `expo-sharing`, nothing sent to the server).
- **Website `<title>` and description in the visitor's language** (`apps/web/lib/meta.ts`, texts
  `meta.*` in `packages/i18n`): picked language (cookie), else the phone's or browser's language
  (Accept-Language); switching the language on the page calls `router.refresh()` so the title follows.
- **Worker log level**: an outbox handler that waits for something expected throws `RetryLaterError`
  (`core/retry-later.ts`) and is logged as `warn` („outbox handler waiting, will retry“); the last
  attempt is still an `error`. Used for the payment-notification letter attachment.
- Still open from §15: Android return from the Stripe page (needs a development build), the „Erledigt“
  chip after „Ich komme“, ops pages without permission showing filters.
- ✅ API, web and ops deployed to the test server 2026-11-25 (`1a13c01`, no new migration; containers
  healthy, `/v1/ready` ok). Still needed to reach testers: a new EAS build of the app.

## 16. Website: one logo and pages open at the top (2026-11-25)

- **One logo source.** The official mark (blue shield, white QR finder squares, one yellow) is defined
  once in `apps/web/lib/brand-mark.ts`. Built from it: `components/brand/logo.tsx` (`LogoMark`, and
  `Logo` with `variant` `onLight` / `onDark` and `size`), the scanner page (`lib/scanner/render.ts`)
  and, via `npx tsx scripts/email-assets.ts`, the e-mail logo (unchanged, byte-identical) and the
  favicon and app icons in `public/icons` (they showed an old shield with a check mark before). The
  footer's star shield (`StarShield`) is gone; header and footer both use `Logo` (footer: white
  „Park“, blue „Shield“, a faint glow on dark). Logo link name `nav.homeLogo` („ParkShield –
  Startseite“ / „ParkShield – Home“); the unused `nav.home` was removed. The API's PDFs and the decal
  already draw the same mark (own copies in `apps/api`, not touched).
- **Bug: the logo on `/app` opened the home page at the footer.** Cause: `scroll-behavior: smooth` on
  `<html>` (globals.css). Since Next.js 16 the router switches it off during page changes only when
  `<html>` has `data-scroll-behavior="smooth"`; without it the router's jump to the top ran smoothly
  and was overtaken by its `scrollIntoView` on the page's elements (footer first). Fix: the attribute in
  `app/layout.tsx`, plus the safety net `components/scroll-to-top.tsx` (top on every path change, not
  for links with a hash and not for back/forward). The logo on the home page itself scrolls smoothly up.
- Tested locally (DE/EN, 1024 px and 375 px): `/app` → logo at the top; footer „Preise“ jumps to the
  section; footer „Hilfe & Kontakt“, „Verträge hier kündigen“, „Vertrag widerrufen“ and the `/app`
  links open at the top; logo on the scrolled home page → smooth to the top; Back restores the position;
  no console errors.
- ✅ Deployed 2026-11-25 (`162ec31`) and re-tested on https://test.park-shield.de with the same results.
  On `park-shield.de` the footer links „Verträge hier kündigen“ and „Vertrag widerrufen“ lead back to
  the home page: until go-live Caddy serves only the public pages there (`infra/single/Caddyfile`,
  `@website`) and redirects everything else to `/` — on purpose, not a scroll bug.

## 17. Android test: „noch kein Abo“ on another phone and the Google Play purchase error (2026-11-25)

Owner report from a real Android phone: after signing in on another phone the app said „Sie haben noch
kein Abo“ (account with an invoice of 21 Nov and a credit note of 23 Nov), and „Zahlungspflichtig
bestellen“ ended in Google Play's „The item you were attempting to purchase could not be found“ and
„Etwas ist schiefgelaufen“.

- **Server data checked, no lost subscription.** Account A (the owner's test account): Stripe contract
  withdrawn on 2026-11-23 (the credit note of 19,95 €); its later Apple sandbox purchase was moved to
  account B on 2026-11-23 (RevenueCat TRANSFER: the same sandbox Apple ID bought on B). Account B
  (a second owner test account): that Apple **sandbox** subscription renewed hourly (a sandbox „year“ is one hour),
  Apple stopped renewing it and it expired on 2026-11-24 11:32 UTC; RevenueCat shows no entitlement.
  Signing in on another phone changes nothing: the API reads only `subscriptions`.
- **Fix: the app says why there is no plan.** `GET /v1/billing/subscription` has a new field `ended`
  (`BillingService.endedSummary`: the latest ended contract while nothing is live or paused, with
  `reason` `withdrawn` / `refunded` / `moved` / `expired`, `endedAt`, `provider`, `contractNo`).
  „Abo und Rechnungen“ shows „Sie haben Ihren Vertrag am … widerrufen“, „Ihr Abo ist am … abgelaufen“
  or „Ihr Kauf bei Apple gehört seit dem … zu einem anderen ParkShield-Konto …“ instead of „noch kein
  Abo“ (app texts `ended*`). Tests: `billing.test.ts` (withdrawn), `store.test.ts` (moved, expired),
  app `portal-screens.test.tsx`.
- **Fix: store purchase errors have their own text.** `storeErrorKey()` (`apps/mobile/src/lib/billing.ts`)
  maps RevenueCat codes: 5 product not available (Play's „item could not be found“), 6 already bought
  (→ „Käufe wiederherstellen“), 7/13 the purchase belongs to another ParkShield account, 20 payment
  pending, 3 purchases not allowed, 2/10/32/35 store not reachable. Used by the paywall and by „Käufe
  wiederherstellen“; unknown codes keep the generic error.
- **The Play error itself is a Play Console / test set-up issue, not code.** The product loaded (the
  paywall showed Play's „€19.99“), so `parkshield_yearly:yearly` exists; Play refuses the purchase
  (ITEM_UNAVAILABLE) when the app was not installed from Play (for example the EAS `preview` APK) or the
  phone's Google account is not an internal tester who accepted the opt-in link. To check: install from
  the internal-test opt-in link (`play-internal` build, §8 item 10), Google account in the tester list
  „ParkShield intern“ and under Settings → License testing (free test purchases), payments profile
  verified. ✅ 2026-11-25: „ParkShield intern“ (2 owner Google accounts) is the internal-test list
  (track active, release 4) and now also the license-tester list. A phone's Google account outside that
  list must be added to it first.
- ✅ 2026-11-25 **first Google Play purchase works** (Samsung phone). Play first showed „Item not found“
  on „Download test app“: the Play Store app was signed in with another Google account than the tester
  who joined in the browser. After switching the Play Store account to the tester's, the app installed
  from Play, the paywall bought `parkshield_yearly` and the account got an active `play_store`
  subscription. The same wrong Play Store account was most likely behind the earlier purchase error.
  License-test subscriptions renew every 30 minutes (a test „year“) and stop after a few renewals; the
  app then shows „Ihr Abo ist am … abgelaufen“, as expected.
- Not a bug: after the new purchase the account showed a car at once. It is the account's own car,
  added on 2026-11-21 with its first (Stripe) plan; vehicles stay with the account when a plan ends
  (the withdrawal only revoked the old QR code, a later purchase issued a new one).
- ✅ API deployed 2026-11-25 (`7726a04`): `ended` is live (the two test accounts answer `moved` and
  `expired`). The app texts reach testers with the next EAS build (`play-internal` for Play).

## 18. Test cases for an external QA company (2026-11-26)

`docs/qa/ParkShield-Test-Cases.xlsx` (source `docs/qa/cases.mjs`, generator `build.mjs`, how-to in
`docs/qa/README.md`): 213 cases in 23 modules for web, scanner, iOS, Android, e-mails, SMS and ops,
with negative, edge, security, accessibility, performance and compatibility cases, a summary sheet,
device matrix and defect log. No credentials inside; basic auth, TestFlight/APK links and staff
invites go to the company separately. Open: send it to the company, agree the window for load and
intrusive security tests, provide app builds (push and Stripe return need a real build).

## 19. NFC decal spec and the company block in the website footer (2026-11-26)

- **NFC decals:** specification in [`docs/nfc-decals.md`](nfc-decals.md) (draft for the owner's
  decision, nothing built). Stage 1: NTAG213 with the same URL as the QR code, locked after writing; the
  URL goes into the job ticket (`nfc` field of `PrintJob`, product `nfc_vinyl_sticker` already in the DB
  enum) and is written by the print partner's encoder or by staff with a new ops page „NFC schreiben“
  (Web NFC, read-back and QR/NFC comparison, UID stored as a blind index in `nfc_tags`). Stage 2: NTAG
  424 DNA with SUN (signed tap counter, keys derived from `NFC_MASTER_KEY_V<n>`), checked on the scanner
  route. Material and placement (inside the glass, „innenklebend“), tests and open decisions are in the
  spec.
- **Website footer:** a company block above „© ParkShield“ — „ParkShield ist ein Angebot von“, company
  name, owner, address, e-mail (mailto) and USt-IdNr., all from `COMPANY` in
  `packages/shared/src/legal-content.ts` (the Impressum's data), texts `common.siteFooter.operatorIntro`,
  `owner`, `country`, `vatId` (DE/EN). The unused hard-coded `common.footer.operator` text was removed.
  The phone number stays on the Impressum only. Checked at 320 px and 1024 px, DE and EN, no horizontal
  scroll; E2E `sprint2.spec.ts` („site footer“) asserts the block.
- Locally the E2E tests „… is linked in the footer and accessible“ fail now and then in dev mode (the
  click lands before hydration, the page stays on `/`); they fail the same way without this change.
- ✅ Deployed 2026-11-26 (`f743aae`): the company block is live on https://park-shield.de and the test site.

## 20. Full run of the 213 QA cases (2026-11-26)

All 213 cases of `docs/qa/ParkShield-Test-Cases.xlsx` were run on the local stack (fake providers);
results per case in `docs/qa/ParkShield-QA-Results-2026-11-26.xlsx` (status, actual result, evidence,
defect log; rebuilt from `results-2026-11-26.mjs` with `fill.mjs`). **189 Pass, 24 Blocked, 0 Fail.**
Automated: API 677, app Jest 182, UI/i18n/shared 58, typecheck and lint green, E2E 134 (120 existing +
14 new in `e2e/tests/qa-blackbox.spec.ts`: old URLs, 404, app link files, security.txt, contact form
validation, unknown/injected codes, message limits, captcha, double tap, tampered status/view tokens,
IDOR on 15 owner routes, ops routes on the public API, security headers, forged Stripe/RevenueCat/
Twilio webhooks, e-mail enumeration, e-mail/phone/address validation and number normalisation, vehicle,
header and new-code rules, cancellation without login). Live check of park-shield.de: noindex header,
HSTS, valid TLS, security.txt until 2027-11-10.

Fixed:
- D-01 ops `/mitarbeitende` and `/mitarbeitende/pruefung` were 355/342 px wide at 320 px (staff shown
  by their e-mail address): names and addresses now wrap (`min-w-0 wrap-anywhere`).
- D-02 ops pages without the permission showed filters, forms and „Noch keine …“ next to the notice
  (open since §15): `/bestellungen`, `/gutscheine`, `/partner`, `/datenschutz`, `/missbrauch/woerter`,
  `/willkommensbriefe` now show only the notice.
- D-03 app: after „Ich komme“ the chip said „Erledigt“ (open since §15): now „Beantwortet“ / „Answered“;
  „Erledigt“ only after the „Erledigt“ action (`alerts/[id].tsx`, `alert-card.tsx`). Needs a new EAS build.
- D-04 `/app/zurueck` without a valid app target answered a bare „Not found“: now 303 to `/app`.
- D-05 case ONB-10 used „0151 2345678“, which is too short for a 0151 number (rightly refused); the
  case now uses 0151 23456789. WEB-07 no longer says „known finding“.
- Tooling: `apps/api/.vitest` (local Vitest cache) is git- and Prettier-ignored (it broke `format:check`).

Blocked (need what a local run cannot give): Face ID / lock (ONB-14, AUTH-06/07/08), sign-in link into
the app (AUTH-02), Stripe declined/3DS cards and customer portal on the test server (PAY-02/03/15),
Android return from Stripe in a dev build (PAY-05, open since §15), network loss while paying (PAY-06),
store purchases, errors and Play pause (PAY-08/09/10/12), push on devices (ALERT-02/06), real inboxes and
spam (MAIL-04), screen readers (A11Y-01/02), device timings and matrix (PERF-02, COMPAT-02/04/06), load
test only with written approval (PERF-03).
- ✅ Deployed 2026-11-26 (`7c15291`): all containers healthy, `/v1/ready` 200, `/app/zurueck` answers 303
  to `/app` on the test site. Still needed: a new EAS build for the app chip fix (D-03).

## 21. Scan page asked for basic auth after „Senden“ (2026-11-26)

- Found by the owner on an iPhone: scanning a test-server QR code opens without a password, but after
  „Senden“ Safari asked „Sign in to test.park-shield.de“. Cancel let the page continue.
- Cause: after sending, the page loads the live chat client `/scanner-assets/socket.io.min.js` (and, with a
  real captcha, `/scanner-assets/frc-sdk.js`). `/scanner-assets/*` was missing from the Caddyfile's
  `@scanner_web` list, so it answered 401 behind basic auth. After „Cancel“ the chat library is missing, so
  the scanner's live chat cannot work; status updates (plain `fetch` to `/v1/alerts/*`) were not affected.
- Fix: `/scanner-assets/*` added to `@scanner_web` in `infra/single/Caddyfile` (public static files, no
  data). Production has no basic auth, so only the test stack was affected.
- ✅ Deployed 2026-11-26 (`cf1a6ca`): `/scanner-assets/socket.io.min.js` and `frc-sdk.js` answer 200,
  the rest of the test site (`/hilfe`, `/v1/ready`) still 401 behind basic auth.

## 22. QA case file 1.1: expected results checked (2026-11-26)

- Owner request: the file for the external testers must say exactly what is correct; anything else is a
  defect. Every „Expected result“ in `docs/qa/cases.mjs` was checked against the code and the test server;
  70 cases rewritten, `docs/qa/ParkShield-Test-Cases.xlsx` rebuilt (same 213 IDs, all „Not run“).
- Corrected facts, among others: `/kuendigen` identifies by name + e-mail + contract number or plate
  (wrong data → same receipt, checked by hand, no end date); `/widerrufen` always gives a receipt, the
  worker refunds or (out of period / store) leaves it to staff; the plan screen is „Abo und Rechnungen“;
  the first lock of a vehicle's first code has no 10-day wait; the app push texts; moderation refuses at
  once; chat input stops at 500, scanner 20 messages; ops session 30 min idle / 12 h; break-glass e-mail
  only when chosen; fixed findings (paywall jump, chip „Erledigt“, ops filters, cancel receipt) are no
  longer listed as known.
- Read me: the alert limits per scanner (one browser on one network). On the test server only
  `ratelimit.alert.scanner_vehicle` is relaxed (1 per minute); 3 per day per scanner and vehicle, 6 per
  hour per scanner and 20 per day per vehicle still applied. ✅ Owner decision the same day: raised on the
  test server (SQL into `app_settings`): `ratelimit.alert.scanner_vehicle_day` 50/day,
  `ratelimit.alert.scanner_global` 60/h, `ratelimit.alert.vehicle` 100/day, `ratelimit.alert.phone_vehicle`
  1/min, `ratelimit.alert.phone_vehicle_day` 50/day; the Read me and the SCAN cases say so. Undo before
  go-live: `docs/status.md` §4 item 1.
- Note: the code default of `ratelimit.alert.scanner_vehicle` is 2 per hour, not „15 minutes“ as
  `docs/status.md` §4 item 1 says; restoring means deleting the override either way.

## 23. „Bin gleich zurück“ / "Be right back" (2026-11-26)

Owner spec (temporary status message per vehicle, scanner „Ich warte“), behind `VEHICLE_STATUS_ENABLED`
(API env, default off). Design and rules: [`vehicle-status.md`](vehicle-status.md).

| Part | State |
| --- | --- |
| Shared rules (presets, durations, text check), migration `20261212000000_vehicle_status`, API (`vehicle-status/`, `/v1/vehicles/:id/status`, `POST /v1/scan/:code/waiting`), outbox jobs + sweep, pushes | ✅ API tests `src/vehicle-status` (12), routes/hardening/seed tests green |
| Scan page card (message, countdown in memory, „Ich warte“, live „Ich komme“), DE + EN | ✅ E2E `e2e/tests/vehicle-status.spec.ts` |
| App: button + bottom sheet on Home and the vehicle screen (`components/be-right-back.tsx`), active banner with mm:ss, „+5 Min“ (off at the cap), „Beenden“, „Aktiv“ chip, „1 Person wartet“, `PS_BRB` notification actions, refetch on focus / foreground / push / silent data message, alert icon for `waiting` | ✅ Jest `be-right-back.test.tsx` (7), whole app suite 188 green; needs a new EAS build |

Owner decisions (2026-11-26): the „Ich warte“ push stays **without the vehicle label** (FCM rule: no
label, plate or name in a push), and the texts stay with **„Sie“** (not the spec's „du“). Deploy to the
test server done 2026-11-26: `VEHICLE_STATUS_ENABLED=true` added to `server.env`, deployed `9618790`
(migration applied, triggers and alert type `waiting` present, flag on in api and worker, new routes
answer, worker started without errors). The app part reaches testers only with a new EAS build.

Device test 2026-11-26 (Samsung SM-S931B, Expo Go over USB against the local stack with fake providers):
two taps activate (first preset, 10 min), the banner counts down, „1 Person wartet“ after „Ich warte“
on the phone's browser (a second tap sent nothing), the WAITING alert with the clock icon and the badge,
„Ich komme“ shows live on the scan page („The vehicle owner is on the way.“), „+5 Min“ and „Beenden“
work and the scan page is the normal one again. Two bugs that only the device showed were fixed: the
bare import `@parkshield/shared` (Metro resolves subpaths only; it would have broken the EAS bundle, a
Jest test now guards it) and `HAS_FIREBASE` in Expo Go (no native Firebase module there). Not testable in
Expo Go: pushes (pre-expiry with „+5 Min“ / „Beenden“, silent „ended“) — needs the EAS build.

## 24. Home page: four new parts (2026-11-26)

The owner had a competitor site (laqeeni.me, Egypt, same idea: QR + NFC sticker, alerts by WhatsApp/SMS,
one-time price) compared with ours. Our home page already covered almost everything; the owner chose to
build the four gaps (`apps/web/components/landing.tsx`, texts in `packages/i18n` `landing.*`, DE + EN):

1. **Situations:** below the four photo cards, the rest of the problem list as chips (Schaden,
   Alarmanlage, eigene Nachricht) and „Dringende Warnungen erreichen Sie auch in Ihrer Ruhezeit.“
2. **„Alles in Ihrer App“** (replaces the old Channels section, which is now its second row „Wenn Sie
   nicht reagieren“): a drawn phone with the alert, the three replies and a chat line, and the owner's
   controls — one-tap replies, anonymous chat, quiet hours (urgent alerts still arrive in the app), block
   sender / lock code, and **„Bin gleich zurück“ only while `VEHICLE_STATUS_ENABLED=true`** (the home page
   reads the same server variable at runtime, `app/page.tsx` is `force-dynamic`; on the test server it is
   on, so `park-shield.de` shows it too).
3. **„Der Aufkleber“** card next to the price: 8 × 8 cm UV-resistant film, inside of the windscreen, six
   designs with the vehicle's name, free PDF to print yourself, one printed decal incl. shipping, every
   further one 3 €.
4. **„Datenschutz in Zahlen“** below the privacy cards, each fact checked in the code: no cookies or
   storage on the scan page; no ads, analytics or tracking (no analytics script in `apps/web`); the push
   carries no content (FCM rule); free text after 7 days, photos after 30 days, alerts after 90 days
   (`run_retention()`, `alert_media`); encrypted data, servers in Germany.

Not copied on purpose: the scanner's location, a one-time price, WhatsApp/Meta, a cookie on the scan
page, invented testimonials or customer numbers (we have no customers yet).

Tests: E2E `a11y.spec.ts` (axe at 320 and 1280 px, WCAG text spacing at 320 px), `sprint2.spec.ts` and
`foundation.spec.ts` green on desktop and mobile. `sprint2.spec.ts` now expects two headings in the
pricing section (the plan and the decal card) and waits for `networkidle` before clicking footer links
(a click during hydration was lost now and then). Screenshots (DE/EN, desktop/mobile) are in the session
notes, not in the repo. **Deployed to the test server on 2026-11-26 (`288e6db`)**: all four parts are live on
`park-shield.de` (with „Bin gleich zurück“, the flag is on there), web and API logs clean.

## 25. Lifetime plan: 29,99 € once, one button under the yearly one (2026-11-26)

Owner decision: next to the yearly plan (19,99 € / year, unchanged) the same plan can be paid **once
for 29,99 €** (one vehicle, everything included, no renewal, nothing to cancel). The owner kept 29,99 €
after being told that only 10 € more than one year will move most buyers to lifetime and end most
recurring revenue from the 2nd year (SMS, server and support costs keep running).

Design (owner: „no new card, one button under the yearly button, persuasive texts and motion“):
- **App paywall** (`components/lifetime-offer.tsx`, used by `CheckoutForm`): under „Zahlungspflichtig
  bestellen – 19,99 € / Jahr“ an „oder“ divider and a yellow box (accent tokens) with the badge „Nur
  10 € mehr – dafür für immer“, „Einmal zahlen. Für immer geschützt.“, „Ab dem 2. Jahr günstiger · in
  5 Jahren 69,96 € gespart“ and the button „Zahlungspflichtig bestellen – 29,99 € einmalig“ (§ 312j).
  A light band sweeps over it three times, then stops (none with reduced motion). The same
  immediate-start checkbox unlocks both buttons. Every number is computed from the real prices
  (`lifetimeCheaperFromYear`, `yearlyTotalCents` in `packages/shared`; the store's prices in store
  builds). Deliberately not used: timers, „only 3 left“, „most popular“, shaming „no“ texts (UWG).
- **Website** (`landing.tsx` `LifetimeButton`, CSS `.lifetime-shine`): the same under „Jetzt bestellen“
  on the pricing card; it links to `/app` like the yearly button (purchases are in the app).
- **Contract**: lifetime = a `subscriptions` row with `interval = 'lifetime'`, `current_period_end`
  NULL, `will_renew` false (migration `20261213000000_lifetime_plan`). Summary/API: `lifetime: true`,
  unified status ACTIVE. Cancellation finds nothing to cancel (request kept for review);
  withdrawal works (refund of the one-time charge, Wertersatz per used day against one contract year,
  TODO legal). Contract confirmation e-mail and PDF say „29,99 € einmalig“, „Laufzeit: dauerhaft, ohne
  Verlängerung“. Renewal reminders and the expiry sweep never touch it.
- **Stripe**: one-time Checkout with `price_data` (no price ID to create), metadata `term=lifetime`;
  `stripe_payment_intent` identifies the contract (webhook + return confirmation idempotent). Settings
  `prices.lifetime_cents` / `prices.store_lifetime_cents` (2999). No promo codes on lifetime.
- **Stores**: a non-consumable read from RevenueCat `non_subscriptions`, same entitlement
  `parkshield_pro`. The app shows the lifetime button in store builds only when the current offering
  has a lifetime package.

**Store set-up (done 2026-11-27):**
1. App Store Connect: in-app purchase **Non-Consumable** `parkshield_lifetime` (Apple ID 6839814481),
   „ParkShield Lifetime“, base country Germany 29,99 €, all countries, German name and description.
   Status „Prepare for Submission“: it goes to review with the next app version, and Apple still needs
   a **review screenshot** of the paywall (upload it on the product page before submitting).
2. Google Play Console (account Dodobasha): one-time product `parkshield_lifetime`, purchase option
   `lifetime` (Buy, backwards compatible), **active**, 174 countries; set as 25,20 € net so Germany is
   29,99 € incl. 19 % VAT.
3. RevenueCat: products `parkshield_lifetime` (iOS and Android, non-consumable) and Test Store
   `lifetime` (29,99 USD, test only), all attached to `parkshield_pro`; package **Lifetime**
   (`$rc_lifetime`) in the `default` offering, above Yearly.

**EAS builds (2026-11-27, from `main`):** iOS `preview` (internal, build `e6527b74`) and Android
`play-internal` (app bundle, versionCode 5, build `002a40e8`) both finished. The Android bundle still
has to be uploaded to the Play internal test track.

**Still to do:** upload the Android bundle to internal testing, App Store review screenshot, a sandbox
purchase on iOS and Android; lawyer (`LEGAL_REVIEW.md` §15).

Not done: upgrading a running yearly plan to lifetime (the paywall stays hidden while a contract is
live); possible follow-up.

## 26. `/favicon.ico` (2026-11-27)

The owner saw the old shield with a check mark next to `test.park-shield.de` in Chrome's address-bar
suggestions. Our icons were already the current mark (`162ec31`), but `/favicon.ico` was a 404, and
browsers ask for that file on their own (history, bookmarks, suggestions) and keep their cached copy
while it fails. `scripts/email-assets.ts` now also writes `apps/web/public/favicon.ico` (16, 32 and 48 px
PNG entries of the same mark); Caddy's public block and `proxy.ts` already let `/favicon.ico` through.
Chrome may still show the cached old icon until it reloads the page's icon (visit the site once, or
clear the browsing data for the site). **Deployed to the test server on 2026-11-27 (`8890db7`)**:
`https://park-shield.de/favicon.ico` answers 200 `image/x-icon`, byte-identical to the repo file.

## 27. NFC stickers: owner decisions and the task prompt (2026-11-27)

The owner reviewed an NFC/inventory prompt of their own; most of it already existed (`qr_tokens` with
`in_stock`/`assigned`/`revoked` and `tag_events`, `token_batches`, `fulfillment.mode = from_stock` with
`FulfilmentService.scanStockSticker`, `docs/nfc-decals.md`). Decisions: the generic NFC sticker replaces
the printed decal (no vehicle name or chosen design; the free PDF keeps both; lawyer accepted), one code
per vehicle, stock produced by us, active at once, old code valid until the new sticker is tested in the
app or 14 days after shipping, inside the glass only, NTAG215, permanent lock after the check. The task is
[`docs/nfc-sticker-prompt.md`](nfc-sticker-prompt.md) (five phases, plan first). Found on the way:
`VehiclesService.claimable/claim` accepts any `in_stock` code of any batch, so in-house stock would be
claimable by customers; the prompt restricts it to partner batches. **Nothing is built yet.**

Phase 0 (same day): the owner answered the five open questions (serial printed, own 80 × 80 mm design,
14 days change-over, delete all test customers on the test server at the deploy, 3 € withdrawal rule
unchanged). Review and plan in [`docs/nfc-sticker-plan.md`](nfc-sticker-plan.md); besides the claim
issue it found that the app's „current code“ is chosen by `created_at` (wrong for stock codes) and that
„Sperren“ stops only one code. **Waiting for the owner's approval before Phase 1.**

**Phase 1 done (2026-11-27, not deployed).** Migration `20261214000000_nfc_stock`: `token_batches.kind`
(`partner` | `inhouse_nfc`) and `chip` (`NTAG215`), `qr_tokens.serial_no` from `qr_tokens_serial_seq`
(shown as `PS-000001`), permission `tokens.export` (admin). API (`FulfilmentService`):
`POST /ops/v1/batches/inhouse` (1–5,000, `tokens.manage`, codes inserted in chunks of 500 by
`TokensService.issueStock`), the print PDF uses the generic design with the serial under the QR code and
the line „Scannen oder Handy anhalten – ohne App“ (`layoutDecal` `serial` / `nfc`; a placeholder until
the owner's own design), `GET /ops/v1/batches/:id/export.csv` (semicolons, UTF-8 BOM; serial, URL, QR
content, NDEF URI, prefix byte, payload hex, batch) and `GET …/qr.zip` (SVG + 1000 px PNG per sticker,
named by serial, at most 2,000 stickers), both `tokens.export` and audited reads. Fixes: in-house stock
can no longer be claimed (`claimable`) and an unpacked in-house sticker shows no set-up offer on the
scanner (`isUnclaimed`): both only for partner batches. Ops: new page **`/lager` „Aufkleber-Lager“**
(batches with serial range, print file, CSV, ZIP, „Als gedruckt markieren“, new batch); `/partner` lists
partner batches only. Tests: API `back-office.test.ts` („in-house NFC stock“), `decal.test.ts`; E2E
`nfc-stock.spec.ts`, `/lager` in the a11y sweep. Next: Phase 2 (programming and checking the chip,
`nfc_tags`, the packing gate) — the Android phone is needed there for Web NFC.

**Phase 2 done (2026-11-27, not deployed).** Migration `20261214000100_nfc_tags`: one row per written
chip (`method` web_nfc | nfc_tools, `uid_bidx` blind index only, `written_at/_by`, `verified_at/_by`,
`locked_at/_by`; a check constraint keeps the order write → check → lock). `StickersService` +
`/ops/v1/stickers` (`tokens.manage`): search by serial (`PS-000123`, `ps123`, `123`) or scanned QR
content, detail, `GET :id/nfc` (URL, NDEF payload, QR SVG — an audited read), `POST :id/nfc/written`,
`:id/nfc/verify` (`nfc_mismatch` is audited; `nfc_other_chip`, `nfc_uid_in_use`), `:id/nfc/locked`
(`confirmIrreversible: true` required, only after a check), `:id/damaged` (revoked, reason `damaged`).
**Packing gate:** `scanStockSticker` takes only in-house stock whose chip is locked (`nfc_not_ready`);
partner decals never go into a customer's order. Batches show `ready`. Ops: `/lager` has „Aufkleber
finden“; `/lager/aufkleber/[id]` writes, checks and locks with Web NFC (Chrome on Android) or guides
through NFC Tools (paste the URL it read). Tests: API „NFC chip of an in-house sticker“, FROM_STOCK
test now packs a locked in-house sticker; E2E with a stand-in `NDEFReader`. Open: the real test with an
NTAG215 on the Android phone (`adb reverse tcp:3001 tcp:3001`, ops at `http://localhost:3001`).

**Phase 3 done (2026-11-27, not deployed).** Migration `20261214000200_change_over`: `qr_tokens.retire_after`
and the ledger kind `stock_sticker`; setting `fulfillment.old_code_grace_days` (14). `ChangeOverService`
(`apps/api/src/vehicles/change-over.service.ts`): packing (`scanStockSticker`) assigns the stock code at
once, copies the vehicle's own design onto it (app and free PDF keep it) and records `stock_sticker`, but
no longer revokes the old code; shipping (`OrdersService.markShipped`) gives the vehicle's other live codes
`retire_after` = now + 14 days; a returned parcel clears it; the owner's test of the new sticker
(„Aufkleber testen“, `ScanService`) revokes older live codes in the same transaction; the worker job
`stickers.change_over` (every 10 min) revokes codes past their deadline (reason `retired_change_over`).
Everything that assumed one live code per vehicle now handles two: the current code is the newest by
`assigned_at` (vehicle list, paid new code design, QR export), „Sperren“ and the ops re-issue stop every
live code, a new subscription issues one fresh code per vehicle, Customer 360 counts vehicles. Stock
stickers never start the 10-day new-code wait and do not count against the „first Sperren“ rule
(`code-rules.ts` ignores `serial_no` codes and `stock_sticker` rows). Tests: API change-over (test ends
it, deadline sweep, returned parcel, „Sperren“ stops both, free new code without the wait). Next: Phase 4
(app card, notices and texts).

**Phase 4 done (2026-11-27, not deployed).** API: `GET /v1/vehicles/:id` → `decal.serial` (`PS-000001` for a
stock sticker) and `decal.changeOver` (`{ oldCodeUntil }` while an older code still works; `null` date until
the sticker ships); `GET /v1/vehicles/:id/print-options` → `shipped.stock` (true with
`fulfillment.mode = from_stock`), and from stock the vehicle name is never checked (`label_invalid` only on
demand). The `decal_shipped` mail says to stick it inside the window, test it with „Aufkleber testen“, and how
long the old code keeps working (`{days}` from the setting). App (`apps/mobile`, needs a new EAS build): the
vehicle screen shows „Ihr Aufkleber“ with the serial and the change-over notice; the print confirmation
shows the generic sticker and the new-code note instead of name, design and preview when `stock` is true.
Texts: home page „Der Aufkleber“ (QR + NFC, neutral, PDF with own design and name), vehicle name hints,
print and welcome texts. **Legal wording** (owner's choice): the „personalised, no withdrawal right
(§ 312g)“ lines in the app paywall, print screen and portal were replaced by „Bei einem Widerruf des Abos
behalten wir den Wert des (bereits) versandten Aufklebers ein.“ — the 3 € rule itself is unchanged; the
AGB/Widerrufsbelehrung (`packages/shared/src/legal-content.ts`) and the contract PDF are **not** changed:
questions in `LEGAL_REVIEW.md` §16. Tests: API (vehicle fields, stock flag, mail), app Jest (sticker card,
change-over notice, stock confirmation; a crash from text outside `<Text>` caught there), web E2E sprint2,
a11y, nfc-stock. Next: Phase 5 (stock overview and low-stock warning).

**Phase 5 done (2026-11-27, not deployed). All five phases are built.** `GET /ops/v1/stickers/stats`
(`tokens.manage`, counts only): ready to pack, chip not written, written but not locked, linked to a
vehicle, of these in change-over, damaged, revoked with a lost batch; `low` below the setting
`stock.low_threshold` (default 50). The ops dashboard shows „Aufkleber bereit zum Verpacken“ and a to-do
when the stock is low (`Overview.stock`, only with `tokens.manage`). `POST /ops/v1/batches/:id/revoke-stock`
(`tokens.export`, admin; `confirm: true` and a note): every sticker of a lost or stolen batch still in stock
is revoked (reason `batch_lost`, audit `batch.revoke_stock`); packed stickers stay active. `/lager` shows the
„Bestand“ card, the warning and „Charge verloren?“ with the confirmation. Note for tests: the ops process
has its own settings cache (`ops.get(SettingsService).invalidate()` after `setSetting`).

**Deploying the NFC stickers (when the owner says so):** migrations `20261214000000`, `…0100`, `…0200`;
then on the test server: delete the test customers and their orders (owner decision, confirm first; staff
stay), create and program a first batch, and only then `fulfillment.mode = from_stock` (until then orders
print on demand). The app part needs a new EAS build. Still open: the real NTAG215 test on phones
(`docs/nfc-decals.md` §10), the lawyer's answers (`LEGAL_REVIEW.md` §16). The owner's sticker design is
in the print file since 2026-11-27 (below).

**Deployed to the test server on 2026-11-27 (`662a338`).** Migrations `20261214000000_nfc_stock`,
`…0100_nfc_tags` and `…0200_change_over` applied; `/v1/ready` 200, `/ops/v1/stickers/stats` answers 401
without a session, logs clean; `park-shield.de` shows the new „Der Aufkleber“ texts. `fulfillment.mode` is
still the default `on_demand` and there is no in-house batch yet, so orders print as before. Not done yet
(each needs the owner): delete the test customers and their orders, create and program the first batch,
then switch to `from_stock`; the EAS build for the app part.

**Test customers deleted (2026-11-27, owner's request and confirmation).** On the test server all 8 customer
accounts were deleted with everything attached (5 vehicles, 7 codes, 13 alerts, 10 subscriptions, 2 orders in
production with their print files, 5 welcome letters, consent records and one Stripe test-mode credit note);
the 3 active Stripe test-mode subscriptions were cancelled first. Kept: the 2 staff accounts, settings and the
audit log. One transaction, in this order (FK traps): `consent_records` (append-only against UPDATE, its
`user_id` would be set to NULL), `decal_order_items` + `decal_orders` (orders only lose their user),
`refunds` (must keep a subscription or an order), then `users`. App Store / Google Play sandbox subscriptions
cannot be cancelled from here; RevenueCat events for the deleted users find no account. The two older print
files of orders deleted on 2026-11-21 (`PRINT-2G7BYV`, `PRINT-QNTMK0`) were deleted too (owner, same day);
`/data/print-outbox` is empty.

**Owner sticker design in the print file (2026-11-27, deployed `7ab12cd` the same day).** The owner's design (picture sent in
chat) is built in code as `apps/api/src/decal/stock-sticker.ts` (`layoutStockSticker`) and used by
`batchPrintFile` for every in-house sticker (`serial_no` set); partner batches keep `layoutDecal`. 80 × 80 mm,
blue frame into the 3 mm bleed, white panel (radius 5.5 mm), the mark + „ParkShield“, „FAHRER
KONTAKTIEREN“, the real per-sticker QR code on the left (black, ECL H, no logo over it, ≥ 4 modules white to
the frame and the divider), the serial `PS-000001` under it, the NFC column on the right (waves, „NFC“,
pill „Handy anhalten“, phone, „Ohne App · anonym“), dark footer with globe + domain and the fixed sentence
(SC-15). Changes against the picture, as advised to the owner: German „Handy anhalten“ instead of „Scan or
Tap“, the serial added, no logo in the QR code, black finder patterns, „Ohne App · anonym“. The removed
`layoutDecal` options `serial` / `nfc` were only used by the old placeholder. For the print shop: reverse
print on clear face-adhesive film (inside the glass), white layer behind, rounded die-cut corners, the
NTAG215 antenna behind the NFC column. Every new batch gets this design; nothing is stored per batch, so
re-downloading the print file of an older batch renders it in this design too.

**Website: QR code and NFC (2026-11-27, deployed `9e984ff` the same day, live on `park-shield.de`).** The home page shows the real printed sticker
(`apps/web/public/images/sticker-nfc.svg`, rendered by `npx tsx scripts/landing-decals.ts` from
`layoutStockSticker`, QR to `/s/BEISPIEL`) in the hero, the demo's scan step and the „Der Aufkleber“ card, and
has a new section `#nfc` after „So funktioniert's“ (`landing.nfc*`: scan the QR code, hold the phone to the NFC
area — iPhone XS and newer, Android with NFC on —, the chip holds only the address and is sealed; heat-reflective
glass may block NFC; the free self-print has the QR code only). Also: eyebrow „Der QR- und NFC-Aufkleber“, steps
1 and 2, demo step 1, FAQ 6 („Wie funktioniert das Handy-Anhalten (NFC)?“). Help centre: new article
`/hilfe/nfc-handy-anhalten` (in the a11y sweep) and NFC lines in „So funktioniert ParkShield“, „Aufkleber
testen“ (old code until the new sticker is tested, at most 14 days after shipping), „Wo klebe ich den Aufkleber
hin?“, „Aufkleber drucken oder zusenden lassen“, „Code sperren und neuen Code erstellen“ (no longer „kostenlos“,
the new-code rules of 2026-11-24 apply) and „Abo und Preis“. Left alone on purpose: „Widerruf und Erstattung“
still says „individuell gestalteter … Aufkleber“ — that wording waits for the lawyer (`LEGAL_REVIEW.md` §16).

## 28. Dark navy website design (owner mockups 2026-11-27)

The owner sent four phone mockups (dark navy, yellow buttons, the real sticker everywhere) and decided:
pricing stays **one card with the Lifetime button** (2026-11-26 decision kept, no second card); the other
pages get a **dark header band with the text on a light background** (legal texts stay easy to read and
print); the home page takes the best of all four mockups; the animations stay; company data stays in the
footer.

**Step 1 done (2026-11-28, deployed `51f1fc2`, live on `park-shield.de`): the home page.** Tokens: class `ps-dark` in
`apps/web/app/globals.css` overrides the `--ps-*` tokens with dark navy values (`@theme inline` makes every
utility follow), so the animated demo and shared parts turn dark without their own code. `PageShell dark`
puts the footer flush under the page. `components/landing.tsx`: hero „Erreichbar bleiben. Privat bleiben.“
(badge „QR + NFC“, price „19,99 € / Jahr“, yellow „Jetzt ParkShield sichern“, „Live-Demo ansehen“ to `#demo`,
the sticker on the windscreen photo with the notification and live status, blue wave), situations as photo
cards, three numbered steps (new icons `sticker`, `nfc`), the live demo with a „Live-Demo“ badge, „Ihr Kontakt –
einfach & sicher“ (QR, NFC, reply, chip safety), privacy and features, owner app and follow-ups, pricing (one
card, yellow border, Lifetime button), FAQ with the first answer open, closing call to action with the price,
the button and the sticker. Corrected against the mockups: the owner does need the app and an account (only
the scanner does not), no vehicle label or serial in the notification, no logo in the QR code, „jederzeit zum
Ende des bezahlten Jahres kündbar“. Tests: E2E heading and button text updated (`sprint2.spec.ts`); a11y sweep
(axe incl. contrast, 320 px, text spacing, keyboard) green.

**Hero on phones (2026-11-28, owner screenshot):** badge, heading and the short line „Kontakt zum Fahrer – ohne
Handynummer.“, then the windscreen photo with the sticker full width (notification inside the photo), then
price, full-width yellow button and the checks. From 1024 px: text and button left, photo right; the longer
`landing.heroDetail` shows there only.

**Step 2 done (2026-11-28, deployed `8527c19`, live on `park-shield.de`): every other page.** `PageShell title={…} intro={…}` renders
`PageTitle` (`components/site-chrome.tsx`): a dark navy band (`ps-dark`, gradient, blue glow, the shared
`Wave`) with the page's only `h1` and an optional intro; the content stays on the light background below. Moved
into it: the legal pages (`LegalPage`), help index (with its intro), help articles (summary as intro), contact
form, `/app`, `/app/anmelden`, `/app/aktivieren`, `/auth/open`, `/kuendigen` (+ received), `/kuendigen/zuruecknehmen`,
`/widerrufen` (+ received), `/v/<token>`, `/datenschutz-anfrage`, `/konto-loeschen-abbrechen`, 404. New pages:
pass `title` to `PageShell` instead of an own `Heading level={1}`.

CI fixes found on the way (red since `9e984ff`): the CSP test searched the help for „iPhone“, which the NFC
article now also mentions (search term now „Fokus-Modus“); the app's icon copy lacked the new `nfc` and
`sticker` icons (`apps/mobile/src/components/icons.tsx`, the app test compares them with the website).

## 29. App paywall: both buttons in the plan card (2026-11-28)

Owner request (screenshots): on the iPhone the yearly „Zahlungspflichtig bestellen – 19,99 € / Jahr“ and the
yellow Lifetime box sat three screens down, after the contract summary, the consent and the sticker note. Now
`/tarif` is **one plan card like the website's pricing card** (`CheckoutForm` in
`apps/mobile/src/components/subscription.tsx`, the screen `src/app/tarif.tsx` only adds title and intro):
„ParkShield“, „Alles inklusive, für ein Fahrzeug“ (`landing.planFor`), the price large with „/ Jahr inkl.
19 % MwSt.“ (`landing.priceInclVat`, the store's price string when the store sells it), the feature list,
then — still directly above the buttons, as `LEGAL_REVIEW.md` §8 requires — term and renewal rule, the
sticker value line (small type), the immediate-start declaration (§ 356 Abs. 4 BGB, never pre-ticked) and the
sticker notice (§ 312g), then the **yellow** „Zahlungspflichtig bestellen – 19,99 € / Jahr“ (new `Button`
variant `accent`), „oder“ and the **outlined** Lifetime button (`components/lifetime-offer.tsx`: small yellow
„NUR 10 € MEHR – DAFÜR FÜR IMMER“ over „Zahlungspflichtig bestellen – 29,99 € einmalig“ with the short shine,
under it „Ab dem 2. Jahr günstiger · kein Abo, nichts zu kündigen“, new key `lifetimeLine`; the old
`lifetimeTitle` / `lifetimeSave` with „in 5 Jahren … gespart“ are gone, which also drops that UWG question in
`LEGAL_REVIEW.md` §15 item 3 for the app). Under the card: the Apple/Google account line, AGB · Datenschutz,
„Käufe wiederherstellen“ and the folded „Vertrag, Verlängerung und Widerruf“ (withdrawal notice, voucher).
Tests: `portal-screens.test.tsx` checks that facts, declaration and both buttons are inside the card and in
that order; app 194/194, typecheck green. **Needs a new EAS build** to reach testers.

**Tested on the owner's Android (Galaxy S25, Expo Go against the local stack, 2026-11-28):** new account
through all five sign-up steps, the card shows name, „Alles inklusive“, price, features, facts, declaration and
both buttons; both buttons stay disabled until the declaration is ticked; the yearly button opened the
(fake) checkout, the payment went through and the app showed „Willkommen bei ParkShield! Ihr Abo läuft.“;
the contract confirmation with its PDF was sent. Fixed on the device: the price and „/ Jahr inkl. 19 % MwSt.“
are now two elements side by side (with large phone fonts the small text broke under the big line height).
Local quirk, not an app bug: `/dev/checkout` and its return use `WEB_BASE_URL` (the PC's LAN address), which
the phone could not reach over Wi-Fi; the test used `adb reverse` and `localhost` instead.

## 30. Website hero: the Lifetime price under the yearly price (2026-11-28)

Owner request: the hero showed only „19,99 € / Jahr inkl. 19 % MwSt.“, the Lifetime price only in the pricing
card further down. Now a second line sits directly under the hero price: „oder Lifetime: **29,99 €** einmalig ·
kein Abo“ (en „or Lifetime: €29.99 once · no subscription“), new key `landing.heroLifetime`, component
`HeroLifetime` in `apps/web/components/landing.tsx`, price from `LIFETIME_PRICE_CENTS`. It links to `#preise`
(the pricing card with both buttons). Checked at 375 px and 1280 px, no horizontal scroll. Deployed 2026-11-28 (`11a941e`), live on test.park-shield.de and park-shield.de.

## 31. Favicon on test.park-shield.de (2026-11-28)

The owner still saw the old shield next to `test.park-shield.de` in Chrome's address-bar suggestions after
§26. Cause: on the test domain every icon file sat behind the test site's basic auth
(`/favicon.ico`, `/icons/*`, `/manifest.webmanifest` answered 401), and Chrome fetches icons for history and
suggestions without those credentials, so it kept its cached old icon. `park-shield.de` was fine (200). The
Caddyfile's `@scanner_web` matcher now lets these three public static paths through without basic auth.
Chrome may need one visit (or clearing the site's browsing data) to replace its cached icon.

**Deployed 2026-11-28 (`734f602`)**: on test.park-shield.de `/favicon.ico`, `/icons/*` and `/manifest.webmanifest`
answer 200 (the ICO byte-identical to the repo file); `/` and `/dev/postfach` still answer 401.

## 32. Welcome letter: one page in the new design, the real price (2026-11-28)

Owner report: the welcome letter in ops (Willkommensbriefe) looked plain next to the contract confirmation
PDF, ran over two pages, and a **Lifetime** customer's letter said „19,99 € pro Jahr“. Cause of the price:
`letter.ts` printed „… kostet {price} pro Jahr“ as fixed text and `WelcomeLettersService.build` took the
price from `BillingService.priceFor` (the yearly Stripe price) for every contract, Lifetime and store
purchases included. Also outdated texts: „Kundenportal“, „Premium: Vertrauenspersonen“, „App, E-Mail, SMS“.

- **Price, term, provider:** new `BillingService.contractPriceCents(sub)` (Lifetime or yearly, Stripe or the
  store price RevenueCat reported) is used by the contract confirmation and the letter, so both print the same.
  The snapshot gets `contract.interval` (`year` / `lifetime`), `contract.provider` and `vehicle.makeModel` /
  `vehicle.color`; the start date is the first purchase, as in the contract confirmation. Lifetime prints
  „ParkShield – Lifetime“, „29,99 € einmalig (inkl. 19 % USt.)“, „Unbefristet (kein Abo, keine Verlängerung)“
  and the Lifetime term (`lifetimeRule()`, shared with the contract confirmation).
- **Letters made before this change keep their frozen snapshot** (a Lifetime customer's old letter still says
  yearly): use „Neu erstellen“ on the customer page in ops.
- **Design** (`letter-pdf.ts`, owner mockup): one A4 page — header with the vector logo mark (or the uploaded
  company logo), company and USt-IdNr. on the right; the address stays in the DIN 5008 window field (DL
  envelope) with the printed sticker beside it (the example sticker PS-000123, drawn as vectors with
  `drawDecal`, never a customer's real code); title with the date; cards „Ihre Vertragsdaten“, „Ihr Fahrzeug“,
  „Kontakt“; „Ihre Leistungen im Tarif ParkShield“ (plan catalog); „So starten Sie“ with four fixed steps
  (App öffnen, Push erlauben, Aufkleber anbringen, QR & NFC testen); the term in short and the closing with
  signature; the footer with the company data. Tests check one page for a five-line foreign address, all six
  services and a signature image. The account e-mail is no longer printed (still in the snapshot).
- **Company texts:** `texts.nextSteps` is no longer printed (the steps describe the app and are fixed) and
  left the ops form; stored versions keep it (optional in the schema). The default welcome text now names the
  sticker „QR-Code oder NFC“; a company-data version saved earlier keeps its own text (edit it in ops →
  Einstellungen → Unternehmen if wanted).
- Shared PDF helpers moved to `apps/api/src/core/pdf-brand.ts` (logo mark, heading fonts, `winAnsi`), so
  letters and billing no longer import each other.

**Deployed 2026-11-28 (`cac8777`)** to the test server.

## 33. NFC sticker end-to-end test with the owner (2026-11-28)

Run together on the test server with real NTAG215 chips, an Android phone (NFC Tools) and the app in Expo Go
(Metro with `EXPO_PUBLIC_API_URL=https://test.park-shield.de`), test account PS-2026-000048, vehicle „NfcTest“,
`fulfillment.mode = from_stock`. Every step was checked in the database as well. **All passed** after one fix.

| Part | Happy path ✅ | Unhappy path ❌ (refused as expected) |
| ---- | ------------- | ------------------------------------- |
| A Stock | PS-000001 found by `ps1`, „Im Lager“, NTAG215 | Unprogrammed PS-000002 scans as not active |
| B Chip (NFC Tools path, ops on the PC) | Write → „Mit NFC Tools beschrieben“ → read URL + serial → „Chip prüfen“ → lock in NFC Tools → „Bereit zum Verpacken“ | Wrong URL (PS-000002's) → `nfc_mismatch` + audit; same chip serial on PS-000002 → „bereits einem anderen Aufkleber zugeordnet“; lock button off until ticked; NFC Tools cannot rewrite a locked chip |
| C Order → test | Neutral confirmation in Expo Go, free order `paid` (not printed), packed with PS-000001, shipped (e-mail, app date 12.12.2026), NFC tap opens the active scan page, „Aufkleber testen“ + test alarm (no escalation) → old code `retired_change_over` | Unlocked PS-000002 cannot be packed; old QR code not active after the test |
| D Discard | PS-000002 „Ausgesondert“ with reason, audit `sticker.damaged` | Empty reason refused; scans as not active |
| E Second change-over | Chip ③ for PS-000003, 3 € Stripe test order, packed, shipped; „Als zurückgekommen markieren“ lifts the old code's deadline; „Sperren“ stops **both** codes; free new code at once (stock stickers never start the 10-day wait) | Already assigned PS-000001 cannot be packed again; empty return note refused |

Findings:
1. **Fixed (`0ff1fab`):** the ops order page had no way to pack a stock sticker (the API `POST /ops/v1/orders/:id/scan`
   existed without a page) and hid „Als versendet markieren“ for `packed` orders. New box „Aufkleber verpacken“ (scan
   the QR code or paste its address; the serial number alone is not accepted, so the packer proves which physical
   sticker goes in) with clear errors.
2. **The installed app build is older than the NFC screens:** ordering there showed the on-demand confirmation (own
   design, „Aufschrift“, the old „kein Widerrufsrecht“ text), although the server handled the order as stock. Needs the
   new EAS build before testers order (also listed in `docs/status.md`).
3. **Web NFC in ops needs a staff passkey on the Android phone.** Without it, staff use the NFC Tools path from a PC
   (tested, works). Option: register a passkey on the phone (a separate staff invite or a synced passkey).
4. **Fixed the same day:** while `fulfillment.mode = from_stock`, `OrdersService.markShipped` ships only `packed`
   (or already printed `in_production`) orders; a `paid` order answers 409 `not_packed` („Erst einen Aufkleber
   verpacken …“ in ops). On-demand shipping is unchanged.
5. Side effect: an abandoned Stripe checkout left order `d97c2f03…` in `pending_payment`; it is never shipped.

Test data left on the server: PS-000001/-002/-003 revoked (chips ① and ③ locked with test URLs), 12 unprogrammed
stickers in stock, two orders for PS-2026-000048. `fulfillment.mode` goes back to `on_demand` (no programmed stock left).

## 34. The app explains the way to protection, step by step (2026-11-29)

Owner request after the NFC test: the steps are not obvious for customers. The app now says it up front and
after every step what comes next (`apps/mobile`, texts in `src/lib/i18n.ts`):

- **Intro:** a fifth slide „In 4 Schritten geschützt“ before the price: account and plan → add the car (QR code
  at once) → order the NFC sticker (the first one free, by post) → stick it inside the windscreen and „Aufkleber
  testen“ (`willkommen.tsx`).
- **„Als Nächstes: …“** under the sign-up progress (`StepProgress` prop `next`: e-mail → name → address → mobile
  number → plan → car) and on both success screens (after the payment: add the car; after the QR code: order the
  sticker or print it yourself).
- **Start, „Nächster Schritt“:** every step has a short explanation (`SetupStep.info`), and the sticker step follows
  the order from `GET /v1/orders` (`stickerState`): no order → „Aufkleber bestellen oder selbst drucken“ (print
  screen); `paid` / `in_production` / `packed` → „Ihr Aufkleber wird vorbereitet“; `shipped` / `delivered` →
  „Aufkleber anbringen und testen“ (vehicle screen). It stays visible after „Ausblenden“ (except while the free
  sticker card says the same). Still four steps, counted as before.
- After ordering: „Bestellt. Als Nächstes: … E-Mail mit der Sendungsnummer … innen an die Windschutzscheibe …
  „Aufkleber testen““.

Tests: app 195/195 (onboarding five slides, next hints, the sticker states). Needs a new EAS build for testers.

**End-to-end run on Android (2026-11-29, owner's Samsung over USB, Expo Go on Metro with
`EXPO_PUBLIC_API_URL=https://test.park-shield.de`, new account `…+psguide1`, vehicle „Guide Car“):** intro (5 slides,
the steps slide), sign-up steps 1–5 each with „Als Nächstes“, refusals (empty postcode/city, 4-digit postcode,
landline, payment without the immediate-start declaration), Stripe test payment (yearly, sandbox), both success
screens, free order („Bestellt. Als Nächstes …“), the Start card through „Ihr Aufkleber wird vorbereitet“ → (shipped
in ops) „Aufkleber anbringen und testen“ → test alarm from the scan page → the sticker step done. All passed.
Fixed on the way (`143c479`): the Face ID offer in the sign-up now says „Als Nächstes: Tarif wählen“; the QR success
screen fits without scrolling; the payment success text no longer repeats the next step; the order text says „in
Ihrem Design“ in on-demand mode (`printShipTextOwn`) and „neutral gestaltet“ only for stock.
Test notes: Expo Go registers no push device, so its Start card stops at „Mitteilungen verbinden“ (a test row in
`user_devices` showed the sticker states; the server removed it itself after the failed push). The Stripe return
link opens the installed ParkShield build instead of Expo Go when both are on the phone (App Links); Expo Go then
shows the success after switching back. A phone that still shows „Seite 1 von 4“ runs an old bundle: force-stop Expo
Go and open `exp://<PC>:8082` again.

## 35. TestFlight (2026-11-29)

New EAS profile **`testflight`** (`apps/mobile/eas.json`): the `preview` settings (API
`https://test.park-shield.de`, EAS environment `preview` with `GOOGLE_SERVICE_PLIST` and the RevenueCat keys) with
`distribution: store` and `autoIncrement`; submit profile `testflight` with `ascAppId` **6838108115** (App Store
Connect „ParkShield“). `production` still points at `park-shield.de` and is for go-live only.

First upload: build `4c6974cf` (1.0.0, build 3), submitted to App Store Connect 2026-11-29; EAS created the App
Store provisioning profile (`U6F26X4UD6`, reusing distribution certificate `F894R898VT`), an App Store Connect API
key (role APP_MANAGER, stored on EAS, so later uploads need no Apple login) and the internal TestFlight group
„Team (Expo)“ with the owner's Apple ID.

Next uploads (from `apps/mobile`, no Apple login needed any more):

```powershell
npx eas-cli build --platform ios --profile testflight --auto-submit
```

Testers: internal testers (App Store Connect team members) in „Team (Expo)“ can test as soon as Apple has
processed the build; external testers need a group under „External Testing“ and one Beta App Review (test account:
an e-mail address, the sign-in code arrives by e-mail). Purchases on TestFlight use the Apple sandbox.

**Testers (2026-11-29):** the owner's business partner is an App Store Connect user with role **Marketing** and
access to **ParkShield only**, and an **internal** TestFlight tester in „Team (Expo)“ (no Beta App Review needed).
External testing was not submitted: Apple's reviewer cannot get past the e-mail code and the German SMS check, so an
external review would need a review login first (open idea, not built). The external group „ParkShield Tester“
exists without a build. Sandbox purchases use an existing sandbox account (Users and Access → Sandbox); an address
that is already a real Apple ID cannot be a sandbox account (Apple refuses it; a Gmail `+` alias works).

**Third tester (2026-11-29):** invited to App Store Connect (role Marketing, ParkShield only) with his iCloud Apple ID
(the first invitation to his Gmail address was deleted on the owner's request); he accepted and was added to the
internal TestFlight group „Team (Expo)“ on 2026-11-30 (a user appears in that list only once the App Store Connect
invitation is accepted). External testing would be no quicker: it needs a Beta App Review of the build, which needs a review login. Apple sandbox account created with a Gmail `+sandbox` alias of his address (password set by
the owner, not stored anywhere in the repo). Google Play: added to the e-mail list „ParkShield intern“ (now 3 accounts),
which is both the internal-test list and the license-tester list; opt-in link as in §8.

**Google Play (2026-11-29):** EAS build `d082f58a` (profile `play-internal`, 1.0.0, versionCode 6, test server) uploaded
by hand in the Play Console (ParkShield → Testing → Internal testing → Create new release; EAS has no Play upload key)
and published to internal testers as release „6 (1.0.0)“ with German release notes. The previous internal release was
4; build 5 (2026-11-27) was never uploaded. For automatic uploads later: a Google Cloud service account with Play
Console rights „Release to testing tracks“, its JSON key on EAS, then
`npx eas-cli build --platform android --profile play-internal --auto-submit`.

## 36. Sticker first, one decal design, no „Erledigt“ button (2026-11-29)

Owner decisions after the TestFlight run:

1. **The sticker is the next step after the car.** The QR success screen („Ihr Auto ist geschützt“) says
   **„Ersten Aufkleber kostenlos bestellen“** while the free first sticker is open; it opens the vehicle screen with
   the print screen on top and the order confirmation already open (`/fahrzeug/drucken/<id>?bestellen=1`).
   Otherwise the button stays „Zum QR-Code“.
2. **Top of the vehicle screen** (`components/sticker-order.tsx`): while the free sticker is open, one large card
   „Ihr erster Aufkleber ist kostenlos“ with „Jetzt kostenlos bestellen“, so an owner who left the app half-way
   finds the step at once. Afterwards the same place shows the newest order's status („Ihre Bestellung vom …:
   Versendet“) and **„Neuen Aufkleber bestellen – 3,00 €“**. The old row „Drucken oder zusenden lassen“ is gone (the
   card leads to the same screen). The Start card's „Aufkleber bestellen“ and the welcome CTA open the confirmation
   directly too.
3. **Print screen:** „Drucken und zusenden lassen“ (free first, later 3 €) comes first, „Selbst drucken –
   kostenlos“ below it.
4. **One decal design for everyone.** No template, no own headline: `DECAL_DESIGN` in `packages/shared`
   („Klassisch“, „Kontaktieren Sie mich“). Removed: the app's design screen, „Design ändern“ (vehicle screen, order
   and new-code confirmation), „Design bearbeiten“ on Start, the API route `PUT /v1/vehicles/:id/decal` (404 now),
   the design query of the preview (old builds still send `template`/`cta`; zod drops them). Every renderer uses the
   one design: preview, PDF/PNG/SVG, the print file of an order (also orders confirmed before), the ops batch print
   file of partner batches, a new paid code. Migration **`20261215000000_one_decal_design`** resets all stored codes;
   order snapshots stay as confirmed (history). Website texts no longer say „mit Ihrem Design“; the unused landing
   samples `decal-bold.svg` / `decal-night.svg` were deleted.
5. **No „Erledigt“ button** on the alert screen: „Ich komme“ says the same. The API route
   `POST /v1/app/alerts/:id/resolve` stays (old builds, E2E), and alerts closed with it still show as done.

Tests: app 197/197, API (vehicles, scan, orders, store, ops, security, decal) 159/159, typecheck, lint and format
green; E2E `qa-blackbox` updated (design route 404), E2E not run.

**Deployed to the test server 2026-11-29 (`cde52a0`):** migration applied, all 21 codes on the test server have
the one design, API ready. The app part needs a new EAS build (TestFlight / Play internal test).

**App icon (same day):** the native app still had Expo's template icons (the blue „A“ on a grid). They are now
rendered from the official mark by `scripts/email-assets.ts` into `apps/mobile/assets`: `icon.png` (1024 px, white
tile, no transparency as App Store Connect requires), the Android adaptive icon (mark in the safe zone on a white
background, `backgroundColor` `#FFFFFF`) with a monochrome silhouette for themed icons, `splash-icon.png` and
`favicon.png`. Visible after the next EAS build.

**Builds (2026-11-29, `e4ac0db`):** Android `play-internal` EAS build `d1e494df` finished (versionCode 7, AAB on
EAS); uploaded by hand and published to internal testers as release „7 (1.0.0)“ with German release notes the same day (the file is 71 MB, too big for browser automation). iOS: the team account's free
EAS iOS builds for November are used up (reset 2026-12-01). A local build (`eas build --local`, needs `fastlane`
and a working CocoaPods) fails on this Mac: Xcode 26.3 rejects `expo-modules-jsi` („sending 'slot' risks causing
data races“), while EAS builds with **Xcode 27.1 on macOS Tahoe 26.6** (image `macos-tahoe-26.6-xcode-27.1`). A
local iOS build needs macOS Tahoe + Xcode 27.1. Each local attempt still raises the remote build number (now 6).
**Done the same day:** the Mac was updated to macOS 27.2 and Xcode 27.2 (27B52, from the App Store, at
`/Applications/Xcode.app`, made the default with `sudo xcode-select -s`, license, `-runFirstLaunch`,
`-downloadPlatform iOS`). The local `testflight` build then passed (1.0.0 build **7**, 32.5 MB, embedded update
channel `preview`) and `eas submit --profile testflight` uploaded it to App Store Connect; after Apple's processing
it is in TestFlight for the internal testers. Local iOS builds: run them from `apps/mobile` with
`npx eas-cli build --platform ios --profile testflight --local --output <file>.ipa`, then
`npx eas-cli submit --platform ios --profile testflight --path <file>.ipa`.
The Play store listing exists as a draft with only the app icon (name, texts, graphics still empty).

## 37. EAS Update: app fixes without a store build (2026-11-29)

Owner decision while planning production (own production server with `infra/single`, the test server stays):
JavaScript-only changes (texts, screens, bug fixes) should reach installed apps without a new build and store
review. `expo-updates` (~58.0.22) is now in the app; it is native, so **only builds made after this commit can
take updates** (the Android build running on 2026-11-29 and every earlier build cannot).

- `app.config.ts`: `updates.url` = the EAS project, `checkAutomatically: ON_LOAD`, `fallbackToCacheTimeout: 0`
  (the start never waits; a downloaded update is used on the next cold start).
- **Channels** (`eas.json`): `preview` (and the profiles that extend it: `play-internal`, `testflight`,
  `simulator`) and `production`. An update to `preview` never reaches store users.
- **Runtime version = app version** (`policy: appVersion`). Raise `version` in `app.config.ts` (1.0.0 → 1.0.1)
  whenever a native module, a config plugin or `app.config.ts` changes; such a change always needs a new build.
  Not the `fingerprint` policy: the Firebase files exist only in EAS, so `eas update` on a laptop would compute a
  different fingerprint and no build would ever take the update.
- **Publish** only with `npm --prefix apps/mobile run update -- preview --message "…"` (or `production`).
  `scripts/eas-update.mjs` sets `EXPO_PUBLIC_API_URL` per channel (the update carries `extra.apiUrl`; a bare
  `eas update` would point the test builds at the live domain) and loads the EAS environment of the same name
  (RevenueCat keys). The `production` EAS environment needs the same variables as `preview` before the first
  production build.
- `HAS_FIREBASE` (`src/lib/config.ts`) now looks only at the binary (native Firebase module present, not Expo
  Go). Before, it also read `extra.firebase`, which under an update comes from the publishing machine (no
  Firebase files) and would have switched push off in every updated build.
- Privacy: the app now contacts Expo's update service at start (IP, platform, runtime version, channel, random
  installation ID): `LEGAL_REVIEW.md` §17.

Tests: app 197/197, typecheck, prettier green. Not yet tried on a device: the first check is a `preview` build,
then a small text change published with `npm run update -- preview`, then two cold starts.

## 38. No captcha in production (2026-11-29)

Owner decision: ParkShield goes live without Friendly Captcha. Until now real production refused to start
without captcha keys, and the scanner alerts (4 routes in `scan.controller.ts`), the website sign-in
(`auth.service.ts`, the app never needed it) and the contact form (`support.service.ts`) verified a solution.

- New env `CAPTCHA_PROVIDER`: `friendly` (default, unchanged: Friendly Captcha, a fake while its keys are empty in
  test environments) or `none` (`NoCaptcha`: every request passes). With `none` the captcha keys are not required in
  production and the `eu` endpoint check is skipped.
- Web: without `NEXT_PUBLIC_FRIENDLY_CAPTCHA_SITEKEY` the contact form shows nothing (before: „Sicherheitsprüfung:
  lokal simuliert“; the i18n key `auth.captchaLocal` was removed) and sends the fixed dev solution, which `NoCaptcha`
  ignores. The scanner page already showed no widget without a sitekey (no change, CSP without captcha hosts).
- What protects the public routes now: per-IP, per-vehicle and global rate limits (`ratelimit.*` settings), the
  scanner phone check (Twilio Verify) and Protected Mode, the SMS cap.
- Test server: unchanged (`CAPTCHA_PROVIDER=friendly` with the fake). Production `server.env`:
  `CAPTCHA_PROVIDER=none`, no `FRIENDLY_CAPTCHA_*`.

Tests: API env + captcha tests 18/18, i18n 13/13, typecheck and lint of api, web and i18n green.

## 39. Production mode of the single-server stack (2026-11-29)

Owner decisions: production gets its **own** Contabo VPS (Cloud VPS 6: 6 vCPU, 12 GB RAM, 100 GB NVMe,
12 months, ordered 2026-11-29, waiting for Contabo's identity check) running `infra/single`; the test server
stays as staging. Lawyer approved the legal texts, so production is indexed (no `noindex`).

- `infra/single/Caddyfile.production`: same TLS settings and privacy log filter as the test stack, no basic
  auth, no `X-Robots-Tag`, `www` → apex, `/ops/*` 404, `/v1/*` → API, everything else → web. Picked by
  `CADDYFILE=Caddyfile.production` in `.env` (`compose.yml` mounts `./${CADDYFILE:-Caddyfile}`); `deploy.sh`
  compares the running Caddyfile with that file. **Not validated with Caddy yet** (no Caddy/Docker on the
  laptop): the first start on the new server does it.
- `setup-env.sh --production <domain>`: new secrets, `.env` with `CADDYFILE` and `REQUIRE_TAG=1`, `server.env`
  with `APP_ENV=production`, `CAPTCHA_PROVIDER=none`, photos off, `VEHICLE_STATUS_ENABLED=false` (owner decides),
  `STRIPE_PRICE_YEARLY` = the live price, the production buckets and an empty line for every live key. The test
  mode (`setup-env.sh <domain> <user>`) is unchanged; both modes dry-run tested with a stub `docker`.
- `deploy.sh <target> [tag]`: a tag must be on GitHub and part of `origin/main`; a server whose `.env` has
  `REQUIRE_TAG=1` refuses deploys without a tag. The log line has the label (tag or `origin/main`) as 5th field.
- Backups: `backup.sh` reads `BACKUP_BUCKET` from `server.env` (test server: none → `parkshield-backups`);
  `install-backup.sh '<cron>'` sets the schedule (production every 6 hours, test unchanged daily 03:15).
- Runbook: `infra/single/README.md` „Production“ (12 steps, later releases with tags).

Open: the server itself (Contabo), live keys, DNS switch, webhooks, production app builds.


### 39a. Production server prepared (2026-11-29)

Done (runbook steps 1–2 of `infra/single/README.md` „Production“):

- The Contabo VPS `vmd214374` is live (its address is in the Contabo panel; not written into this public repo).
  Reinstalled from the panel with Ubuntu 24.04 (tab „Advanced/Custom Image Installation“, **Enable Root User**
  on, SSH key from Contabo „Secrets“; the standard tab offers no key), then `bootstrap.sh`: Docker, ufw
  (22/80/443), fail2ban, key-only SSH, 4 GB swap. Only the owner's laptop key is on it: every further person
  adds their own key (`authorized_keys`). Anything done on the server before the reinstall is gone.
  On a fresh server `bootstrap.sh` can fail with „Could not get lock /var/lib/dpkg/lock-frontend“ while the
  first-boot updates run: wait (`cloud-init status --wait`) and run it again.
- Buckets in the same Contabo Object Storage (`eu2`, no extra cost): `parkshield-prod-backups` (panel) and
  `parkshield-prod-audit` with **Object Lock** and versioning on. The panel cannot enable Object Lock, so the
  audit bucket was created through the S3 API (`aws s3api create-bucket --object-lock-enabled-for-bucket`, the
  `amazon/aws-cli` image on the test server with its S3 keys); same lock state as `parkshield-audit`. Both use
  the account's one S3 key pair (the panel has no second pair per bucket).
- CI on `main` was red since `cde52a0` (`sprint3.spec.ts` still changed the removed decal design route);
  fixed in `229cd00`, green.

Next (paused on the owner's request until Diyar is back, so two people do not set up production at once):
deploy `229cd00` (or later `main`) to the test server, tag it `v1.0.0`, then runbook steps 4–12 (build,
`setup-env.sh --production park-shield.de`, live keys by the owner, start, backups, staff invite, DNS,
webhooks, checks).

## 40. Complimentary access (Gratiszugang): plan only (2026-11-29)

Owner request: staff grant full access by e-mail (influencer, friends and family, partner, team,
promotion), no payment, same rules as paid customers (first printed decal free, then 3 €). Plan and the
owner's three decisions in [`docs/complimentary-access.md`](complimentary-access.md): a fourth subscription
provider `complimentary` plus a `complimentary_grants` table; grants to accounts with a live paid
subscription are refused; Influencer built now; claim only by sign-up/sign-in with the invited address.
Phase 1 (backend: migration, service, ops API, claim at sign-in, billing exclusions, 12 API tests) done
2026-11-29, details in §13 of the plan; the setting `complimentary.enabled` is off by default. Phase 2 (ops
page „Gratiszugang“, dashboard split, Customer 360, E2E) done the same day (§14). Phase 3 (e-mails, resend, welcome
letter line, §15) done too. Phase 4 (app: paywall skipped, „Mein Plan“, §16) done too. Phase 5 (E2E, Android run, two fixes, §17)
done too. **Test server runs `401ab71`** (2026-11-29): both migrations applied, permissions there,
`complimentary.enabled` switched on (audited, owner request). The app part went out as **EAS Update on
`preview`** the same day (Android group `73a1d75f-…`, iOS group `ba98e290-…`, runtime 1.0.0): preview builds
that already contain expo-updates load it on their second cold start. First update from Windows: `--platform
all` failed on the web export, and the message lost its quotes; `scripts/eas-update.mjs` now publishes Android and
iOS one after the other and quotes the arguments on Windows. Production: not yet.

## 41. Production runs v1.0.0 (2026-11-29)

The owner tested scan, alert, chat, „Ich komme“ and a test payment on the test server (`401ab71`) on his
phone. Tag **`v1.0.0`** = `ca743d4` (after `401ab71` only docs and `apps/mobile/scripts`, so the server code is
exactly what was tested). `infra/single/deploy.sh root@<production> v1.0.0` built, migrated (40 migrations, last
`20261216000100`) and started the stack.

- Checked on the server: `APP_ENV=production`, `NODE_ENV=production`, `CAPTCHA_PROVIDER=none`, `/v1/ready` 200,
  `/v1/plans` 1999 / 2999, web 200, ops API 200, no errors in any log. Production refuses fakes, so every
  provider key is real: Stripe **live** (restricted key, live yearly price), RevenueCat, Mailjet, Twilio + Verify,
  FCM, the production S3 buckets, `APP_IOS_TEAM_ID`, `APP_ANDROID_SHA256`; `VEHICLE_STATUS_ENABLED=true`
  (owner decision). `REVENUECAT_WEBHOOK_AUTH` was generated on the server (enter it in RevenueCat with the webhook).
- **Caddy is stopped** (`docker compose stop caddy`): `park-shield.de` still points to the test server, so its
  ACME challenges failed. Start it right after the DNS switch: `docker compose up -d caddy`.
- Empty on purpose: `STRIPE_WEBHOOK_SECRET` (create the live webhook after the DNS switch), `APP_STORE_URL`,
  `PLAY_STORE_URL` (after the store release), `HEARTBEAT_URL_WORKER` (optional).
- `complimentary.enabled` is off in production (default); the owner decides.

Backups done the same day: `install-backup.sh '15 */6 * * *'` (cron every 6 hours, key
`/root/parkshield-backup.key`), first run by hand uploaded `parkshield-20261129T191657Z.dump.enc` to
`parkshield-prod-backups` and the restore check passed (72 tables). The owner copies the key into his password
manager (`ssh root@<production> cat /root/parkshield-backup.key`, never into a chat).

First staff account the same day: „Diyar Hussein“ (superadmin, admin, abuse_moderator), invited with
`ops-invite.sh`, passkey registered through the SSH tunnel on `http://localhost:3001` (audit `staff.invite`,
`staff.passkey_registered`, `staff.login`). Windows: run `ssh` with double quotes outside and single quotes
inside (`cmd` ignores `'…'`), and stop a local `npm run dev` first, its ops app holds port 3001.

DNS switch done the same day: the owner changed the root A record of `park-shield.de` at Strato to the
production server (`www` is a CNAME to it; `test`, MX, DMARC, SPF and Mailjet untouched); public resolvers had it
within minutes (TTL 150 s). `docker compose up -d caddy` got Let's Encrypt certificates for `park-shield.de` and
`www` at once. Checked: home, `/hilfe`, `/impressum`, `/datenschutz`, `/app`, `/.well-known/*` (Team ID in the
apple file), `/v1/ready`, `/v1/plans` 200; `www` 301 to the apex; `/ops/*`, `/dev/*` 404; no `X-Robots-Tag`
(production is indexable; `/robots.txt` does not exist yet). `PUBLIC_DOMAIN` removed from the test server's `.env`
(backup `.env.bak-public`) and its Caddy recreated; `test.park-shield.de` unchanged behind basic auth.

Live webhooks the same day: **Stripe** endpoint `we_1UhESEC3nTyUBPvPwRYX36oK` (live, the 7 events) created through
the API on the server, its signing secret written straight into `server.env` (never shown), API restarted, a
wrongly signed request answers 400. **RevenueCat**: webhook „ParkShield production“ → `/v1/webhooks/revenuecat`,
**Production only**, Authorization = `REVENUECAT_WEBHOOK_AUTH` (entered by the owner); the test event answered 200
and is stored in `billing_webhook_events`. The test server's webhook is now **Sandbox only**. Not verified yet: a
real Stripe payment + refund and a real store purchase reaching production.

Was next: DNS switch at Strato (A records of `park-shield.de` and `www` only; never MX,
DMARC, SPF or Mailjet), `docker compose up -d caddy`, remove `PUBLIC_DOMAIN` from the test server's `.env`,
live webhooks (Stripe 7 events → `STRIPE_WEBHOOK_SECRET`, RevenueCat), a real payment + refund, scan, push, SMS.

## 42. iOS build 7 gets no push; „paid at once“ was a store transfer (2026-11-29)

Owner report from the iPhone (TestFlight build 7, test server): notifications allowed in iOS, the app's
„Benachrichtigungen“ showed „Aus“ and „Mitteilungen sind eingeschaltet“ at once, „Noch kein Handy … angemeldet“,
and a test scan brought no push. Also: twice the subscribe button reported success without any store sheet.

- **No push, root cause:** build 7 was built locally (`eas build --local`, §36). The iOS Firebase file is the EAS
  **secret** file variable `GOOGLE_SERVICE_PLIST`, which only EAS's own builders can read (`eas env:list`
  shows it as secret), and `apps/mobile/firebase/` on the Mac holds only the README. So the binary has the React
  Native Firebase module (`HAS_FIREBASE` is true) but no Firebase config: no FCM token, `registerDevice()` never
  calls the API. Evidence on the test server: the last iOS row in `user_devices` is from 01:56, before build 7.
  **Fix needs a new iOS binary:** an EAS build (free iOS quota from 2026-12-01) or a local build with
  `GoogleService-Info.plist` downloaded from the Firebase console into `apps/mobile/firebase/` first. New guard:
  `scripts/check-firebase.mjs` runs as the `eas-build-pre-install` hook and stops every build except `simulator`
  when the Firebase file of its platform is missing.
- **App texts:** when the system allows notifications but no device reached the API, „Benachrichtigungen“ now
  says so (`pushNotRegistered`) with „Erneut anmelden“ instead of „Mitteilungen sind eingeschaltet“.
- **Prompt after payment** (owner decision): the success screen after the payment opens the notification
  explanation (`/push-erlauben`) at once; after the first QR code only if still open. Tests:
  `src/__tests__/push-setup.test.tsx`. Published as **EAS Update on `preview`** the same day (Android group
  `b7dbd3fc-…`, iOS group `ba8baa74-…`, runtime 1.0.0); builds load it on their second cold start.
- **iOS build 9 with Firebase** (the same evening): the plist was downloaded from the Firebase console (project
  `parkshield-f4861`) into `apps/mobile/firebase/` (git-ignored). A local build copies only the files git tracks,
  so the default path misses it (attempt 8 stopped in the new hook, as intended); pass the absolute path:
  `GOOGLE_SERVICE_PLIST="$PWD/firebase/GoogleService-Info.plist" npx eas-cli build --platform ios --profile
  testflight --local --output <file>.ipa` (in `apps/mobile`). Build **9** contains `GoogleService-Info.plist`
  (`de.parkshield.app`) and `aps-environment = production`; `eas submit --profile testflight` uploaded it to App
  Store Connect. **Verified on the owner's iPhone the same evening:** the device registered again on the test
  server (`user_devices.last_seen_at` 22:05 UTC) and a test scan arrived as a push.
- **„Paid without a sheet“ is not a payment:** RevenueCat `TRANSFER` events at 2026-11-28 02:56 and 2026-11-29
  17:10. The sandbox Apple ID already owns the Lifetime non-consumable (bought 2026-11-29 00:51 by an earlier
  test account); StoreKit answers a repeat purchase of an owned non-consumable at once and RevenueCat moves it to
  the new account (the old one becomes `expired`). Nothing was charged twice. Real customers see the same only
  with a second ParkShield account on the same Apple ID.

## 43. First production app builds (2026-11-29)

So the owner can test `park-shield.de` with a real app before the store release. Production builds talk only to
`https://park-shield.de` (`eas.json` profile `production`, channel `production`); the test builds keep the test
server.

- **EAS environment `production`** had only the two Firebase files; the public RevenueCat SDK keys
  (`EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `…_ANDROID_KEY`) were copied from `preview` (plaintext, public keys).
  Without them a production build would sell the plan through the Stripe page instead of the stores.
- **iOS build 10** (1.0.0, profile `production`), built locally like build 9 (`GOOGLE_SERVICE_PLIST` absolute
  path, `--profile production`): contains the Firebase plist, `aps-environment = production`, the bundle has
  `park-shield.de` and no test domain. Uploaded with `eas submit --profile testflight` (the profile only supplies
  the ASC app id). TestFlight's internal group „Team (Expo)“ has exactly the owner and his partner, so only they
  get it; the external group „ParkShield Tester“ only gets builds assigned by hand. TestFlight installs the newest
  build: to go back to the test server, install build 9 under „Previous Builds“.
- **Android versionCode 8** (profile `production`, app bundle) built on EAS. Play's internal testing list
  „ParkShield intern“ has a third tester, so the production build does not go there: it is shared through
  **Internal app sharing** (owner decision). Its Terms of Service were accepted with the owner's approval and
  Google is generating the internal-sharing signing keys („may take up to 48 hours“). Then: upload the AAB there,
  restrict the link to the owner, enable internal app sharing in the Play Store app, uninstall the test app first
  (different signing key).
- Internal app sharing turned out to need a published app („needs to be published before you can use internal app
  sharing“), so the owner's Android production test uses a direct install instead: profile **`production-apk`**
  (`extends: production`, internal distribution, APK; same channel `production`, so EAS Updates reach it). Uninstall
  the Play test app first (different signing). Google Play Billing usually does not work in a sideloaded build; the
  in-app subscription was already checked on iOS.
- TestFlight / internal app sharing purchases are store sandbox purchases: no money, and the production
  RevenueCat webhook (Production only) ignores them; the app's `/v1/billing/store/sync` still activates the plan.
  The real-money check is a 3 € sticker order through Stripe live, refunded afterwards.
- **Real-money check passed (2026-11-29/30):** the partner paid a 3 € print with build 10 (Stripe live, his bank
  statement shows it); `payment_completed` arrived, the order went to `in_production`, the internal payment mail
  was sent with its PDF. The owner refunded it in ops (Erstattung, „Kulanz“, 3,00 €): the restricted live key
  can refund, `charge_refunded` arrived, credit note **GS-2026-000001** and the customer mail went out.
  Findings: „Kulanz“ refunds money but leaves the order `in_production` (only „Mangelhafter Aufkleber“ sets
  `refunded`), so that order was set to `refunded` and the partner's earlier unpaid attempt (`pending_payment`,
  Stripe page closed) to `canceled` by SQL, each with an audit entry `order.status_fixed` (via cli). Unpaid
  print orders never expire (no `checkout.session.expired` handling) and show as „Zahlung offen“ in ops.
  Stripe prints the account's support phone (the owner's mobile) on card statements: Settings → Public details.

## 44. Order confirmation screen (2026-11-29)

Owner request: after „Jetzt bestellen“ (the free sticker) and after a paid order (3 € print, 3 € new code with its
sticker) the app shows a real confirmation instead of a one-line banner. `components/order-confirmation.tsx`:
success moment („Bestellung eingegangen“), the order number (first 8 characters of the order id, upper case), the
amount („Kostenlos“ or the price), the delivery address, and „So geht es weiter“ with four steps (confirmed ✓ → we
print and pack, „In Bearbeitung“ → sent by post with an e-mail and tracking number → stick it on and test it).
The print screen opens it as `/fahrzeug/bestellt` after a free order or a successful Stripe payment; the paid new
code shows it above the new QR code. Tests: `src/__tests__/order-confirmation.test.tsx`. Published as EAS Update on `preview` (Android `8f83979a-…`, iOS
`9fd706f7-…`) and `production` (Android `34cccfc5-…`, iOS `ab004f64-…`) on 2026-11-30.

## 45. App Review login (2026-11-30)

Apple's (and Google's) reviewers cannot receive our sign-in e-mail or an SMS to a German mobile number, so the app
could not pass review. `apps/api/src/auth/review-login.ts`: with `REVIEW_LOGIN_EMAIL`, `REVIEW_LOGIN_CODE` (6 digits)
and `REVIEW_LOGIN_PHONE` (E.164) set in `server.env`, that one address signs in with the fixed code (a normal
`magic_link_tokens` row with the fixed code's HMAC, so the 5-wrong-codes limit, the 15-minute expiry and every rate
limit stay; no e-mail is sent) and confirms only that one number with the same code (no Lookup, no Verify, no SMS,
no „linked“ SMS). All three empty: off (the default). The escalation SMS after 30 minutes still goes to that number,
so it must be one the owner controls. The reviewer gets e-mail, code and number in App Store Connect → App Review
Information (and Play's app access instructions). Tests: `src/auth/review-login.test.ts`.
**On** since 2026-11-30 on the test server and in production (tag **`v1.0.1`**): `review@park-shield.de`, the owner's
mobile number, a separate random code per server (in each `server.env`, backup `server.env.bak-review`). Checked on
both through the local API: sign-in with the code, the number confirmed with the code, no SMS. The owner reads the
production code with `ssh root@<production> "grep ^REVIEW_LOGIN_CODE= /opt/parkshield/src/infra/single/server.env"`.
Store texts, review notes, privacy answers and the screenshot list: [`docs/store-listing.md`](store-listing.md).

## 46. Legal pages without the draft notice (2026-11-30)

The owner reported that the lawyer approved all legal texts (2026-11-29), but every legal page (`/datenschutz`,
`/impressum`, `/agb`, `/widerruf`, `/barrierefreiheit`, `/sicherheit`) still showed „Entwurf: Die endgültige Fassung
erstellt ein Rechtsanwalt für IT-Recht in Phase 0.“ – a risk for App Review (the privacy policy must be final).
`apps/web/components/legal-page.tsx` no longer shows it; the key `legal.draft` is gone from `de.ts` and `en.ts`. In
English the info note „The German version is legally binding.“ stays. The `TODO [LEGAL REVIEW]` code comments in
`packages/shared/src/legal-content.ts` are not visible and stay as the list of points the lawyer checked.
Live in production with tag **`v1.0.2`** (2026-11-30); `/datenschutz`, `/impressum`, `/agb`, `/widerruf` checked.

App Store Connect the same night (signed in with the partner's App Store Connect user): version 1.0 texts
(`docs/store-listing.md`), build 10, App Review information (`review@park-shield.de`, the owner entered the code),
manual release; App Information (subtitle, Utilities / Lifestyle, no third-party content), age rating 4+, price Free
with Germany as base country, App Privacy (8 data types, App Functionality, linked, no tracking) **published**.
Screenshots: five German ones (Start, Warnung with „Ich komme“, Chat, Warnungen, Fahrzeuge) from the partner's iPhone
14 Pro Max, scaled from 1290 × 2796 to the required 1179 × 2556 (iPhone with Dynamic Island, medium display; Apple
scales them for the other sizes). **Submitted for App Review on 2026-11-30 01:07 (build 1.0.0 (10), „Waiting for
Review“, submitted by the owner after he entered the review code).** Release is manual: after approval the owner
presses „Release“.


## 47. Google Play App content complete (2026-11-30)

Play Console → App content is filled except the release itself (details in `docs/store-listing.md`, „Google Play“):
trader status (the owner), sign-in details, target audience 18+, content rating (IARC: **USK ab 0**, PEGI 3), Data
safety (8 types, nothing shared, delete-account URL = the help article
`/hilfe/daten-herunterladen-und-konto-loeschen`). That article now names the app steps (Konto → Ihre Daten → Konto
löschen), the e-mail route and the 8-year invoice retention, as Google asks for the delete-account link
(`apps/web/lib/help-articles.ts`, commit `61ddbdb`); live in production with tag **`v1.0.3`** (2026-11-30, checked).

The production AAB versionCode 10 (EAS `0b46ebfe`) has no `READ_MEDIA_*` / `READ_EXTERNAL_STORAGE` (checked in the
AAB manifest), so the photo and video declaration clears once it is uploaded. Next: closed testing (12 testers for
14 days on the personal account) or the organisation account, then production with Germany only.

**Closed testing set up (2026-11-30):** track „Closed testing - Alpha“, all 177 countries (owner decision: testers may
live outside Germany; production stays Germany only), testers = email lists „ParkShield intern“ (3) and
„ParkShield Closed Test“ (48 addresses from the owner), feedback `contact@park-shield.de`, release **10 (1.0.0)**
(production build, `park-shield.de`) with German notes. Play still asked for the photo and video declaration because
the internal testing track held build 7 (with `READ_MEDIA_*`); internal testing now runs **12 (1.0.0)** (EAS
`3c49e884`, profile `play-internal`, test server, no gallery permissions) and the error is gone. The owner sent all 16 changes
for review on 2026-11-30 (Publishing overview: „Changes in review“). After Google's review the 14-day clock for at least 12 opted-in
testers starts (personal developer account), then production access can be requested.
Note: testers outside Germany cannot finish the sign-up (German mobile number required); they still count as testers.

## 48. robots.txt and sitemap.xml (2026-11-30)

Search Console mailed „Excluded by 'noindex' tag“ for 19 pages of `park-shield.de`: Google last crawled them on
2026-11-24 … 28, while the test server (with `SITE_NOINDEX=1`) still served the domain. Production has sent no
`noindex` since the DNS switch on 2026-11-29 (checked: `/`, `/agb`, `/hilfe`, `/app` without `X-Robots-Tag` or robots
meta tag). New: `apps/web/app/robots.ts` and `sitemap.ts` (lists in `apps/web/lib/seo.ts`), read at request time:
with `SITE_NOINDEX=1` (test server) `Disallow: /` and an empty sitemap; otherwise everything allowed except personal
links and flows (`/s/`, `/v/`, `/v1/`, `/auth/`, `/app/…`, `/dev/`, `/design`, `/datenschutz-anfrage`,
`/konto-loeschen-abbrechen`), and the sitemap lists home, `/app`, help centre and every article, contact, security,
accessibility, cancel/withdraw and the legal pages (`WEB_BASE_URL` as origin). E2E `e2e/tests/seo.spec.ts` (every
listed page answers 200). Owner, after the deploy: Search Console → Sitemaps → add `sitemap.xml`; the noindex report
→ „Validate fix“; URL Inspection → „Request indexing“ for the home page. Live in production with tag **`v1.0.4`**
(2026-11-30, checked: robots.txt, 33 URLs in the sitemap, `/v1/ready`); the test server answers `Disallow: /`.

**Production on Google Play (2026-11-30):** Google approved the organisation account, so the 14-day closed test is no
longer required (the closed test itself was approved too). Production track: Germany only, release **10 (1.0.0)**,
sent for review by the owner. **Managed publishing is on**: after approval the owner presses „Publish“ in Publishing
overview, planned together with the iOS release. Before that: „Sperren“ the „Mein Auto“ code shown in the store
screenshots and clean the production test data.
**Approved (checked 2026-12-03):** Publishing overview shows „Changes ready to publish“ with 2 changes: Production
10 (1.0.0) „Start full rollout“ and Countries / regions „Add 1 country / region: Germany“. Nothing is live on Google
Play until the owner presses „Publish 2 changes“ (managed publishing). The app sits in the **organisation** developer
account „Diyar Hussein“ (the second Google account in Chrome), not the personal one.
**Published 2026-12-03:** „Publish 2 changes“ pressed on the owner's go-ahead; Publishing overview shows „Last
published on December 3, 2026“ and no pending changes. **Android 1.0.0 (10) is in production on Google Play, Germany
only, full rollout** (it can take up to an hour to show in the store). Next Android release: build from `main` (1.2.0)
with the `production` profile, same flow as iOS (§49).
Store page live (checked 2026-12-03): https://play.google.com/store/apps/details?id=de.parkshield.app (developer
„Diyar Hussein“, USK ab 0, In-App-Käufe). Still open: `PLAY_STORE_URL` on the production server, so `/app` shows the
Google Play button (`park-shield.de/app` had no Play link on 2026-12-03).
**Store badges on `/app` (2026-12-03):** `apps/web/components/store-badges.tsx` draws black App Store / Google Play
badges (Apple logo, four-colour Play logo, German „Laden im“ / „Jetzt bei“, English „Download on the“ / „Get it on“).
Plain https links on purpose: on an iPhone `apps.apple.com` opens the App Store app, on Android `play.google.com` opens
the Play Store app, directly on ParkShield. The visitor's own platform (user agent, iPadOS = Mac with touch) comes
first with a yellow ring; on a computer both are equal. Server values (`.env` of `infra/single`):
`APP_STORE_URL=https://apps.apple.com/de/app/parkshield/id6838108115` and
`PLAY_STORE_URL=https://play.google.com/store/apps/details?id=de.parkshield.app`.
The same badges sit on the home page under the hero buttons and under the closing „Jetzt ParkShield sichern“
(`landing.tsx`); `app/page.tsx` and `app/app/page.tsx` read both URLs at request time through `lib/store-links.ts`.
Without the two values no badge is shown (home) or „Die App erscheint in Kürze“ (`/app`).
Both URLs set in `server.env` on the test server and production (2026-12-03); live in production with tag
**`v1.0.9`** (`0d583a7`, checked: two badges of each store on `/`, one each on `/app`, `/v1/ready` 200). Semgrep's
`regex_dos` rule flags regexes on the user agent, so `detectPlatform` uses `includes()`.

**App Store: Guideline 2.1 Information Needed (2026-11-30):** Apple wants a screen recording on a device and notes
2–6. Draft and recording script: `docs/store-listing.md`, „App Review reply“. Done the same day: the App Review Notes
now hold points 1–6 (text as in `docs/store-listing.md`, review number unchanged), the reply with the owner's screen
recording (iPhone, build 10) was sent at 12:20 and version 1.0 (build 10) was resubmitted at 12:21: „Waiting for Review“.
A second short recording (blocking and reporting a sender, „Absender blockieren“) was added at about 12:35 as the
App Review Information attachment (replies are closed while waiting) and note 1 names both recordings.

## 49. Release workflow after the first store release (2026-11-30)

Standing rule for everyone (people and agents) once iOS 1.0.0 (10) is approved. It keeps the store app, the
production server and the test builds apart:

| | Store (production) | Test |
| --- | --- | --- |
| App build profile | `production` | `testflight` / `preview` / `play-internal` |
| EAS Update channel | `production` | `preview` |
| Server | `park-shield.de` (deployed from a tag `v1.x.y`) | `test.park-shield.de` (`origin/main`) |

**While a version waits for review:** keep developing on `main`, deploy to the test server, publish JavaScript to
`preview` and upload new `testflight` builds (a new upload never touches the build under review). Never publish an
EAS Update to `production` (the reviewer's build and every store install would load it), never deploy a production
tag that breaks the reviewed build, and leave `version` in `apps/mobile/app.config.ts` as it is.

### 1. Release
1. Apple approves → the owner presses **Release** in App Store Connect (manual release).
2. Smoke test from the App Store against `park-shield.de`: sign in, vehicle visible, a test alert arrives as push.

### 2. Mark what is in the store (once per store version)
3. Tag the commit the store build was made from, e.g. `app-v1.0.0` (the commit is in the build details on
   expo.dev). Every later fix for that store version starts from this tag.
4. Note the store release in `docs/status.md`.

### 3. Open the next version (right after the release)
5. On `main`, raise `version` in `apps/mobile/app.config.ts` (`1.0.0` → `1.1.0`). Apple closes a version once it is
   released, so new builds need a higher one; and `runtimeVersion` follows `version` (`policy: 'appVersion'`, §37),
   so nothing published from `main` can reach the store's 1.0.0 installs any more.

### 4. Daily work on new features
6. Commit to `main`, deploy to the test server (`infra/single/deploy.sh`). Production does not change.
7. JavaScript-only change: `npm --prefix apps/mobile run update -- preview --message "…"`.
8. Native change (module, config plugin, `app.config.ts`): a new TestFlight build, 1.1.0 (11), (12) … against the
   test server: `cd apps/mobile && npx eas-cli build --platform ios --profile testflight` (Android:
   `--profile play-internal`).
9. Never run `update -- production` from `main` for new features.

### 5. Server changes for production
10. Production moves only with a new tag (`v1.0.3`, …) and its deploy (`infra/single/README.md` „Production“).
11. Every production release must keep working with **every app version still installed** (some people never
    update): only add API fields, routes and columns; never remove or rename what an older app uses; deploy the
    server **before** the app version that needs it.

### 6. Urgent fix for store users (JavaScript only)
12. Branch from the store tag (`app-v1.0.0`; `version` there is still `1.0.0`) and fix it there.
13. Test: from that branch publish to `preview`; it reaches a 1.0.0 test build (TestFlight build 9) on the test server.
14. Publish: `npm --prefix apps/mobile run update -- production --message "…"`. Every 1.0.0 store install loads it
    on its next start, no review.
15. Bring the same fix into `main`.

A fix that needs native code cannot go out as an update: it is a new store version (section 7).

### 7. Ship the new features to the store (1.1.0)
16. Test everything on TestFlight against the test server.
17. Deploy the server part to production first (tag, deploy, check).
18. Store build: `cd apps/mobile && npx eas-cli build --platform ios --profile production` (build number
    increments itself), then `eas submit`.
19. App Store Connect: new version **1.1.0**, „What's New“, choose the build, submit for review with manual release.
20. After approval: Release, tag `app-v1.1.0`, raise `version` to `1.2.0` on `main`; the cycle starts again.

### Android
The same flow with the same `version`. There is no Play production release yet (production access pending); the
first one is a `production` build (AAB) from the same commit as the current store version.

## 50. Account deletion blocked by sticker orders, „account deleted“ mail every 10 min (2026-12-01)

**Found on production:** a deleted owner received „Your ParkShield account has been deleted“ every 10 minutes
(19 times). The worker log showed `decal_order_items_qr_token_id_fkey` (`ON DELETE RESTRICT`) blocking the
delete: deleting a user cascades to `vehicles` → `qr_tokens`, but sticker orders are kept for bookkeeping
(`decal_orders.user_id SET NULL`), and their lines pointed at the QR code. So **no owner who ever ordered a
sticker could be deleted**, and `PrivacyService.runSteps` mailed `account_deleted` *before* the delete, on every
retry of the `accounts.delete` job (every 10 min). Two accounts were stuck on production.

**Fix (code, tested locally):**
- Migration `20261217000000_order_items_keep_on_erasure`: `decal_order_items.qr_token_id` nullable,
  `ON DELETE SET NULL` (the order line keeps product and price, loses only the code).
- `privacy.service.ts`: the `account_deleted` mail goes out only after the delete committed.
- Tests in `privacy/privacy.test.ts` (owner with a sticker order is deleted and mailed once; no mail while
  the delete keeps failing).

**Production (2026-12-01, owner's approval):** the migration's `up` SQL was applied by hand in one transaction
(key now `ON DELETE SET NULL`), without a deploy, so the next `accounts.delete` run could delete the two stuck
accounts (with the old code still running each gets one last mail). Verified 2026-12-01 15:07: both deleted, no worker error since; their requests stay `in_progress` for the manual steps. The migration is not recorded in
`schema_migrations` there; the next production deploy runs it again, which is harmless (it drops and re-adds the
same key).

**Deployed 2026-12-01:** `7f0c684` on the test server, then tag **`v1.0.5`** on production (migration
`20261217000000` recorded, key `SET NULL`, column nullable; no errors after the restart; home page, `/hilfe` and
`/v1/ready` answer 200). The same release forces `cross-spawn` ≥ 7.1.0 (npm override, advisory
GHSA-ghv9-86vm-4v8m, dev-only), which had turned the CI OSV scan red.

**Follow-up, retention fallback (2026-12-01, `v1.0.6`):** the two stuck accounts were in fact deleted by the hourly
`run_retention()` (fallback for due deletions), not by `accounts.delete`. It deleted the users row but left the
request's `parkshield_db` step `pending`, which ops may not tick (automated step), so the requests could never be
closed. Migration `20261217000100_retention_marks_erasure` (only the last block of the function changes): it
marks that step done, deletes, and closes the request when no step is open (tests in `db/retention.test.ts`).
Deployed: test server `fbd1058`, then tag **`v1.0.6`** on production. The two existing requests (requested
2026-11-30) got the step set to `done` by hand (exactly 2 rows). **Open for staff in ops → Datenschutz:** their
manual steps Mailjet, print partner, support mailbox and Twilio, then close them. The retention path sends no
„account deleted“ mail; it only runs when `accounts.delete` did not finish first.

**Print files (2026-12-01, owner's approval):** the 6 print files of the two deleted customers (orders
`PRINT-GP7JSN`, `PRINT-P3VQD5`, `PRINT-MDYSMV`, PDF + job-ticket JSON) were deleted from `data/print-outbox` on
production; the other customers' files stay. Staff can now tick the `print_partner` step of both requests in
ops. `PRINT-GP7JSN` and `PRINT-MDYSMV` are still `in_production`: cancel them in ops, do not ship.

## 51. Marketing reel „Bruno“ (2026-12-01)

A 41 s vertical reel (1080 × 1920, 30 fps, H.264 + AAC) for Instagram/TikTok: Bruno, a cartoon dachshund,
explains in German how a passer-by reaches a car owner through the ParkShield decal (no app, no account, no
phone number) and gets „Ich komme“ back. Everything is in `marketing/reel-bruno/`, no third-party assets:

- `script.json` (text per segment) → `voice.py` (German TTS, `out/voice/*.mp3`, `out/voice.wav`, `out/timeline.json`)
- `scene.html` (the animated scenes, drawn in SVG/CSS, driven by the timeline) → `node render.mjs --events`
- `sfx.py` (numpy: music bed + sound effects → `out/final.wav`)
- `FFMPEG=$(which ffmpeg) node render.mjs` → `out/bruno-reel.mp4` (needs `playwright` and `qrcode` resolvable)

Finished video: `marketing/reel-bruno/out/bruno-reel.mp4`. Not posted anywhere yet.

## 52. Ad storyboard „Lena & Max“ (2026-12-01)

Concept storyboard for the four ad episodes in `marketing/ad-lena-max/scripts.md` (owner's script): character
sheet (`out/cast.png`), one sheet per episode with four key frames (`out/sheet-e1.png` … `sheet-e4.png`) and
the end card (`out/end-card.png`). Drawn in SVG (`storyboard.html`), rendered with `node render.mjs`
(needs `playwright`; single frames go to the git-ignored `out/frames/`). It follows the script's production
rules: the sticker is the real artwork (`apps/web/public/images/sticker-nfc.svg`), every phone screen is a
yellow „ECHTE AUFNAHME“ placeholder for the real screen recording, no licence plates, „KI-generiert“ on
every frame. Concept only; the final ad still needs the real recordings, voices and music.

## 53. Episode 1 „Licht an“ as an animated video (2026-12-01)

`marketing/ad-lena-max/ep1/out/folge1-licht-an.mp4` (31.8 s, 1080 × 1920, 30 fps): the script's episode 1 with
Lena and Max animated in the storyboard style (`../art.js`, shared with the storyboard), German subtitles,
„KI-generiert“ on every frame and the end card. Voices are ElevenLabs (`voice/*.mp3`, flow „ParkShield Folge 1 –
Licht an“): Lena = „Emily – Natürlich & Sympathisch“, Max = „Christian – klar, unaufgeregt und nahbar“, neighbour
= „Old Hubert – Grumpy“, narrator = „Lukas German“; keep these voices for episodes 2–4. Music and sound effects are
synthesized in `mix.py` (no licences needed).

Build (from `marketing/ad-lena-max`): `python3 ep1/mix.py` (timeline + `out/final.wav`), then
`FFMPEG=$(which ffmpeg) node render-episode.mjs ep1` (needs `playwright`; `--still 3,18` for single frames). All
times live in the episode's `mix.py` (`LINES`, `CUTS`, `EVENTS`). Shared code: `art.js` (drawing), `episode.js`
(timing, subtitles, inserts, end card), `mixlib.py` (voices, music, sound effects), `render-episode.mjs`.

**Not final:** the three phone inserts (12.9–14.9 s scan page, 18.2–20.0 s push + „Ich komme“, 20.0–21.6 s „Der
Fahrer kommt“) are yellow „ECHTE AUFNAHME“ placeholders; the script requires the real screen recordings there
(demo account, demo vehicle, German UI). Replace them in the edit, or put the recordings into the scene.
The cloud environment allows `elevenlabsusercontent.com` since 2026-12-01 so the voice files can be downloaded.

## 54. Episode 2 „Zugeparkt“ as an animated video (2026-12-01)

`marketing/ad-lena-max/ep2/out/folge2-zugeparkt.mp4` (32.1 s): Lena with her coffee finds Max' car double-parked
next to hers, taps the sticker (NFC), sends „Ich bin zugeparkt“; Max (bakery queue) apologises at once, runs back
with his bread and drives off; Lena: „Erledigt!“. Same voices as episode 1 (ElevenLabs flow „ParkShield Folge 2 –
Zugeparkt“); „Erledigt!“ and the narrator reuse episode 1's takes. Build: `python3 ep2/mix.py`, then
`node render-episode.mjs ep2`.

**Not final:** placeholders for the real NFC tap (filmed for real per the script, 8.3–10.6 s), the scan page with
„Ich bin zugeparkt“ (10.6–14.4 s), Max' push + „Ich komme“ (18.0–19.6 s) and „Der Fahrer kommt“ (19.6–21.0 s).

## 55. Episode 3 „Fenster offen“ as an animated video (2026-12-01)

`marketing/ad-lena-max/ep3/out/folge3-fenster-offen.mp4` (31.4 s): rain starts („Regen in drei, zwei …“, narrator),
Lena with her umbrella sees Max' rear window open, sends „Fenster offen“ with a photo; Max (office meeting) runs back
with his jacket over his head and closes the window: „Du hast mein Auto gerettet!“ – „Erledigt!“. Same voices (flow
„ParkShield Folge 3 – Fenster offen“); „Erledigt!“ and the closing narrator reuse episode 1's takes. Build:
`python3 ep3/mix.py`, then `node render-episode.mjs ep3`.

**Publish only while alert photos are live** (script rule A4; `ALERT_PHOTOS_ENABLED` is off in production until
the legal review, status.md §4a). **Not final:** placeholders for the real scan page with the photo step
(8.6–14.4 s; demo car, no plate, no people) and Max' push + alert with the photo + „Ich komme“ (18.2–20.4 s).

## 56. Episode 4 „Bin gleich zurück“ as an animated video (2026-12-01)

`marketing/ad-lena-max/ep4/out/folge4-bin-gleich-zurueck.mp4` (31.1 s): Max stops for a moment to load boxes from a
shop and sets „Bin gleich zurück“ (5 min) in the app; Lena finds her car blocked, scans, sees his message first and
taps „Ich warte“; Max gets „Jemand wartet an deinem Fahrzeug“, comes out with the last box: „Bin schon da – danke
fürs Warten!“, drives off; „Erledigt!“. The end card adds „Neu in der App: Bin gleich zurück.“ Same voices (flow
„ParkShield Folge 4 – Bin gleich zurück“); „Erledigt!“ and the narrator reuse episode 1's takes. Build:
`python3 ep4/mix.py`, then `node render-episode.mjs ep4`.

**Publish only once „Bin gleich zurück“ is released in the store app** (script rule A4). **Not final:**
placeholders for the real app flow (4.6–9.4 s), the scan page with Max' message and „Ich warte“ (12.2–16.2 s) and
Max' push + „Ich komme“ (16.2–18.8 s); use the app's exact labels.

## 57. Episode 5 „Kofferraum offen“ (Christmas market) as an animated video (2026-12-01)

`marketing/ad-lena-max/ep5/out/folge5-kofferraum-offen.mp4` (34.3 s), from the owner's script `ep5/script.md`. The
script asks for a 3D feature-film look; the owner chose the 2D style of episodes 1–4 instead (2026-12-01). Story: a
snowy Christmas market, Max' tailgate open and full of presents; Lena's paper note under the wiper blows away into a
Glühwein mug („Klassisch … klappt nicht.“); she taps the sticker and sends „Kofferraum offen“; Max (Glühwein stand)
runs back, closes the tailgate and gives her a gingerbread heart: „Du hast Weihnachten gerettet!“ – „Erledigt!“; the
narrator ends with „ParkShield. Frohe Weihnachten.“ Winter outfits (`winter: true`), the open tailgate with presents
(`trunkOpen`) and the note on the wiper (`note`) are new options in `art.js`; jingle bells, slide whistle and splash
in `mixlib.py`. Same voices (flow „ParkShield Folge 5 – Kofferraum offen“); „Erledigt!“ reuses episode 1's take.
Build: `python3 ep5/mix.py`, then `node render-episode.mjs ep5`.

**Not final:** placeholders for the real QR scan or NFC tap and the scan page with „Kofferraum offen“ (14.6–18.4 s),
Max' push + „Ich komme“ (21.4–22.7 s) and the scanner's „Der Fahrzeughalter ist unterwegs.“ (22.7–23.8 s). There
is no alert type „Kofferraum offen“: the scanner picks „Eigene Nachricht“ and types „Kofferraum offen“.

**Real labels in all episodes (checked 2026-12-01 against `packages/i18n`):** the scripts' bracketed labels differ
from the app. Problem list: „Blockiert Ausfahrt“, „Licht an“, „Fenster offen“, „Schaden“, „Alarmanlage“, „Wird
abgeschleppt“, „Eigene Nachricht“; after „Ich komme“ the scan page says „Der Fahrzeughalter ist unterwegs.“; the
„Bin gleich zurück“ button on the scan page is „Ich warte“. The placeholders of episodes 1, 2, 4 and 5 now name these
labels (videos re-rendered). Spoken lines and captions quote no UI label.

## 58. iOS 1.0.0 released in the App Store (2026-12-01)

Apple approved iOS 1.0 (build 10) after the App Review 2.1 answer (§47). Released by hand in App Store Connect
(„Release This Version“, Germany only) on 2026-12-01: status „Ready for Distribution“. The steps of §49:

- **Tag `app-v1.0.0` = `5bc9b40`.** Build 10 was built locally (§43, no commit on expo.dev); its app code is that of
  `3b6c90b` (2026-11-29 23:25, the next `apps/mobile` change came at 23:54). The `production` channel already
  carries one EAS Update (runtime 1.0.0, iOS and Android) made from `5bc9b40` (order confirmation screen,
  JavaScript only: `git diff 3b6c90b 5bc9b40 -- apps/mobile` touches no native file). Store users therefore run
  `5bc9b40`, so the tag is there: a hotfix branched from it keeps that screen.
- **`main` opened 1.1.0:** `version` in `apps/mobile/app.config.ts` is `1.1.0`, so the runtime version of everything
  built or published from `main` is 1.1.0 and can no longer reach the 1.0.0 store installs. Test builds from
  `main` are 1.1.0 (11), (12) … (TestFlight build 9 stays the 1.0.0 test build for hotfixes, §49 step 13).
- Still open: the smoke test from the App Store against `park-shield.de` (sign in, vehicle, test alert as push;
  §49 step 2) and the first Android production release (production access pending).

## 59. iOS 1.1.0: the store purchases and German (2026-12-01)

**Found on the live store page (1.0, released the same day):** both store products were still „Prepare for
Submission“: the subscription `parkshield_yearly` (19,99 €) and the non-consumable `parkshield_lifetime` (29,99 €).
They were never added to the 1.0 submission, so Apple never approved them and **the store app cannot sell
anything**: RevenueCat gets no products, the paywall shows `storeUnavailable` („Der Store ist gerade nicht
erreichbar“) and no Lifetime button (`lib/purchases.ts`). App Review did not notice because sandbox purchases work
with unapproved products. Apple: the first subscription and the first non-consumable must be submitted **with a new
app version**. The page also listed the language as „Englisch“ only (no localizations in the bundle).

**1.1.0:**
- `06d7a5f`: `CFBundleDevelopmentRegion = de` and Expo `locales` (`apps/mobile/locales/de.json`, `en.json`) with the
  Face ID and photo permission texts, so the bundle has `de.lproj` / `en.lproj`. Native change, so a new build.
- iOS build **1.1.0 (11)**, profile `production` (EAS cloud, environment `production` with Firebase and the
  RevenueCat keys), from `06d7a5f`. The app changed only slightly since 1.0.0 (Android permissions, a build
  profile, the locales), so it needs nothing new from the production server.
- App Store Connect: version **1.1.0** created, „What's New“ (German) saved, manual release.
- `parkshield_lifetime` had no review screenshot (the yearly one had). Added: the Android paywall with both buttons
  (from the owner's WhatsApp composite, scaled to 1290 × 2796; Apple rejects other sizes) and a review note that
  the iOS paywall shows the same „29,99 € einmalig“ button.
- **Submitted 2026-12-01 ~22:40 (owner approval):** one review submission with 4 items: iOS 1.1.0 (build 11),
  `parkshield_yearly`, its subscription group „ParkShield“ and `parkshield_lifetime`; all „Waiting for Review“,
  manual release. The version page has no purchases section any more: each product (and the group) is added with
  its own „Add for Review“ → the existing „Draft Submission“, then the version, then „Submit for Review“ in the
  draft panel.
- Build 11 reached App Store Connect only after ~1 h 40 min: `eas submit` waits silently in the EAS **free tier
  queue** (it did not hang; the queued submission survives a killed CLI, so a second `eas submit` only queues a
  duplicate, cancelled on expo.dev). Use `--no-wait` and check expo.dev → Submissions. After approval: Release, tag `app-v1.1.0`,
  raise `version` to `1.2.0` (§49 section 7).
- **Lesson:** a version that adds the first store products must list them on the version page before
  submitting; check in App Store Connect that each product reads „Waiting for Review“ together with the app.

## 60. `v1.0.7`: ws and minimatch advisories (2026-12-01)

CI turned red on two advisories published the same day: **ws** 8.21.3 (GHSA-37g9-w4hg-h9qr, high: memory
exhaustion through unbounded pong replies; production dependency of socket.io, engine.io and socket.io-client, so
`npm audit` failed) and **minimatch** 11.0.5 (GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4, GHSA-hqmv-qgp3-jx75;
dev-only, the OSV scanner failed). Fixed with root `overrides` like `cross-spawn`: `ws` `^8.23.0` (now 8.23.1,
`d09952e`) and `minimatch` `^11.0.8` (now 11.0.10, `35c38a6`). npm kept the old versions on `npm install`; `npm
update <pkg>` applied the override. CI green on `35c38a6`; test server deployed and checked (`ws` 8.23.1 in the
`api` container, `/v1/ready` and the socket.io polling handshake 200); then tag **`v1.0.7`** on production, the
same checks plus the public pages, no errors in the API and worker logs.

## 61. iOS 1.1.0 approved, tag `app-v1.1.0`, `main` opens 1.2.0 (2026-12-02)

The owner reports that Apple approved iOS 1.1.0 (build 11) with the four review items of §59. **Correction
(2026-12-02):** the version then still waited as „Pending Developer Release“ (manual release, §59), so the store kept
offering 1.0; released in App Store Connect on 2026-12-02 on the owner's go (Germany only), now
„Ready for Distribution“ (Apple's store pages and the lookup API can take a few hours to show 1.1). §49 section 7,
step 20:

- **Tag `app-v1.1.0` = `06d7a5f`**, the commit build 11 was made from (§59). `apps/mobile` is unchanged from there to
  this commit, and the `production` channel has no EAS Update for runtime 1.1.0, so store users run exactly that code.
  Urgent JavaScript fixes for 1.1.0 branch from this tag (§49 section 6, with 1.1.0 instead of 1.0.0).
- **`main` opened 1.2.0:** `version` in `apps/mobile/app.config.ts` is `1.2.0`, so nothing built or published from
  `main` reaches the 1.1.0 (or 1.0.0) store installs. Test builds from `main` are 1.2.0 (12), (13) …
- **1.0.0 installs can buy too:** the purchase code was already in 1.0; only the products were missing (§59). Apple
  made them available as soon as they were approved with 1.1.0, before the version itself was released: the owner's
  real purchase (below) was made that way.
- **Real purchase done (owner report, 2026-12-02):** the owner bought the yearly subscription with real money in the
  App Store version 1.0, after the products were approved and before 1.1.0 was released; the payment succeeded and
  was charged through Apple. Still to confirm in passing: the
  subscription shows as active in the app, in RevenueCat and in ops (source App Store); cancel or keep it as the owner
  decides.
- **Originally open (owner):** the smoke test from the App Store against `park-shield.de` (§49 step 2) and one real
  purchase: the paywall shows 19,99 € / Jahr and „29,99 € einmalig“ (no „Der Store ist gerade nicht erreichbar“),
  the subscription is active in the app, in RevenueCat and in ops (source App Store), a test alert arrives as push;
  then cancel in iOS Settings → Apple ID → Abonnements (refund via reportaproblem.apple.com if wanted).
- Android: unchanged, release 10 (1.0.0) in Google's review with managed publishing (§48); its store products were
  active on Google Play already, so the iOS problem of §59 does not apply there.

## 62. Stock sticker 80 × 50 mm for the print partner (2026-12-02)

The owner ordered 10 sample QR + NFC stickers from a print partner whose die-cut tools have no 80 × 80 mm shape, only
80 × 50 mm. New **landscape variant of the in-house stock sticker** (`layoutStockSticker(..., format: '80x50')` in
`apps/api/src/decal/stock-sticker.ts`): the same elements as the owner design, the QR code on the left (29.6 mm,
33 modules at ECL H = about 0.9 mm per module, ≥ 4 modules of white to the frame, the divider and the curved footer,
checked by `decal.test.ts`), the mark, „FAHRER KONTAKTIEREN“, the NFC hint, „Ohne App · anonym“ and the serial number
in the right column (the NFC inlay goes behind it), a lower footer with the domain and the trust sentence. 80 × 80 is
unchanged and stays the default.

- **Ops:** Aufkleber-Lager → each batch has „Druckdatei 80 × 80 mm (PDF)“ and „Druckdatei 80 × 50 mm (PDF)“
  (`GET /ops/v1/batches/:id/print.pdf?format=80x50`, file `parkshield-batch-<id>-80x50.pdf`, 86 × 56 mm pages with
  3 mm bleed; the audit entry `batch.print_file` records the format). The CSV and the ZIP are the same for both sizes.
- **NFC with a print partner (owner decision 2026-12-02 for the samples):** the partner writes one NDEF URI record
  per sticker from the CSV column `ndef_uri`, matched by serial number, and **does not lock** the chip. On arrival,
  per sticker in ops: „geschrieben (NFC Tools)“, „Chip prüfen“ (read-back must equal the QR URL), then lock it
  ourselves; failures „Beschädigt“. If partner writing becomes the normal route, add a method `partner` to
  `NfcMethod` (now recorded as `nfc_tools`).
- **Deployed 2026-12-02:** CI green on `192678c`, test server deployed and checked (`/v1/ready` 200, the new layout in
  the `ops-api` container); then tag **`v1.0.8`** on production, the same checks plus the public pages, no errors in
  the API, worker and ops API logs. The owner downloads the 80 × 50 file for the batch PS-000001 … PS-000010 in ops.

## 63. Episode 5 „Kofferraum offen“ in 3D (2026-12-02)

Owner request: the Christmas-market episode once more in 3D, made in the repository without an external
AI video service. `marketing/ad-lena-max/ep5-3d/`:

- `scene.html` renders the 3D shots with three.js r170 (vendored under `marketing/ad-lena-max/vendor/three`,
  MIT, ignored by Prettier) through `world3d.js` (low-poly characters, the car with the real sticker
  artwork, the market, snow, bloom). The phone shots, the end card and all subtitles are the 2D overlay of
  `episode.js`; phone screens stay „ECHTE AUFNAHME“ placeholders, „KI-generiert“ on every frame.
- Phone inserts (2026-12-02): `marketing/ad-lena-max/scanner-screen.js` redraws the scan page (problem tiles,
  „Eigene Nachricht“, message form, status steps) and the owner's chat in the app (quick replies from the
  setting `chat.quick_replies`) in German from the real texts, with a made-up vehicle („Kombi“), instead of
  the „ECHTE AUFNAHME“ placeholders. Other episodes can use `scanCustomInsert`, `chatReplyInsert` and
  `scanReplyInsert`.
- `mix.py` reuses the voices, timeline and sound of `ep5/mix.py` (`voice` is a symlink to `../ep5/voice`).
- Build: `python3 ep5-3d/mix.py`, then `node render-episode.mjs ep5-3d` (Chromium uses SwiftShader for
  WebGL; about 10 minutes for 34 s). Output `ep5-3d/out/folge5-kofferraum-offen-3d.mp4`.
- The car is a Mercedes-style estate without any badge or star (`makeCar` in `world3d.js`): it drives in and
  parks at the start (nose dips while braking, body rocks, brake lights, headlights, exhaust), the tailgate
  opens, and at the end the tailgate slams and the indicators flash twice when Max locks it. Extra sounds
  (engine, door, lock) are added in `ep5-3d/mix.py`. Max wears a camel coat and dark jeans.

## 64. Episode 6 „Licht an in Paris“ in 3D (2026-12-02)

Owner request: the same kind of ad with other characters, a different idea and Paris or Tokyo as the
background. `marketing/ad-lena-max/ep6-paris/` (33 s, 1080 × 1920): a Seine quai at dusk with the Eiffel
Tower across the river (`makeParis` in `world3d.js`: Haussmann buildings, river with light reflections, a
pleasure boat, Paris lamps, plane trees, the café „Café Lumière“; the tower sparkles). New cast: **Noah**
(passer-by with a baguette) and **Clara** (the owner, beret, at the café). Clara's car still has its
headlights on; Noah scans the sticker and taps „Licht brennt noch“ → „Warnung senden“ (`scanTileInsert`),
Clara answers „Ich komme“ in the app's alert screen (`alertReplyInsert`), walks over and switches the
lights off (double flash), thanks Noah („Merci!“ – „De rien!“). No brand badge on the car, no plate.

- Voices (ElevenLabs flow „ParkShield Paris – Licht an“): narrator „Lukas German“, Noah „Luca – Funny &
  Warm“, Clara „Merle – Fresh and Natural“; `voice/*.mp3`. Speakers `noah`, `clara` added to `mixlib.py`.
- Build: `python3 ep6-paris/mix.py`, `npx prettier --write ep6-paris/out/timeline.json`, then
  `node render-episode.mjs ep6-paris` (about 10 minutes). Output `ep6-paris/out/folge6-paris-licht-an.mp4`.
- Note: the launch market is Germany; the Paris setting is only the ad's scenery.

## 65. Episode 7 „Zugeparkt“ – realistic AI video (2026-12-02)

Owner request: a new ad with the scenes and characters of the owner's photorealistic storyboard (Jonas in a
navy jacket, Sophie in a beige trench coat), as real video at no extra cost. Higgsfield has no credits (free
plan), so the six shots were made with **Kling 2.5 Turbo through ElevenLabs** from the plan's monthly
credits (≈ 2,125 credits per 5 s shot, ≈ 12,750 in total; voices ≈ 340). `marketing/ad-lena-max/ep7-real/`:

- `ref/p1…p6.png`: start frames cropped from the storyboard (panel numbers painted out, the made-up
  notification text left out). They are in the public repository because the video tool needs a URL.
- `clips/` (git-ignored) holds the six generated clips; `out/frames/` (git-ignored) their frames, made with
  ffmpeg (`fps=30`, 1080 × 1080; c6 16:9 cropped to hide a badge remnant).
- `scene.html` draws each clip over a blurred copy of itself with our real logo (app icon) and a caption, and
  shows the real scan page (`scanTileInsert`, „Fahrzeug versperrt Ausfahrt“) and the app's alert screen
  (`alertReplyInsert`, „Ich komme“) between the shots; end card `sEnd`. „KI-generiert“ on every frame.
- Voices: narrator „Lukas German“, Jonas „Daniel – Conversational“, Sophie „Emily – Natürlich &
  Sympathisch“; speakers `jonas`, `sophie` in `mixlib.py`.
- Build: `python3 ep7-real/mix.py`, the frame extraction, then `node render-episode.mjs ep7-real` (~3 min).
- Known: the sticker in shot 2 is the storyboard's design, not the printed sticker.

## 66. Episode 8 „Fenster offen – Regen“ – realistic AI video with talking characters (2026-12-03)

Owner request: a new scene from the owner's storyboard „Rette dein Auto, bevor es zu spät ist“ (Ben leaves
his car with the window open, it starts to rain, Mia scans the sticker, Ben gets the alert in the mall and
comes back) and the characters should **speak on screen**. `marketing/ad-lena-max/ep8-regen/`:

- `ref/*.png`: start frames from the storyboard (public, the video tool needs a URL).
- Talking shots (c2 Mia, c5 Ben, c6 Ben, c7 Mia) are **OmniHuman 1.5 lip-sync** (image + our own TTS line),
  ≈ 2,100–3,700 credits each; c1 (Ben walks away) and c3 (scan in the rain) are Kling 2.5 Turbo (≈ 2,125
  each). In total ≈ 15,600 credits for video, plus keyframes and voices. The mix plays the same voice files at
  the clip starts, so lips and audio stay in sync.
- `clips/` and `out/frames/` are git-ignored. Frames: `ffmpeg -vf "tpad=stop_mode=clone:stop_duration=2,
  fps=30,scale=-2:1080"`; the lip-sync clips are shorter than their scenes, so `FRAMES` in `scene.html`
  holds the last frame. `CLIP` entries also carry a shown aspect and a crop centre (16:9 sources cropped to 4:5).
- Real scan page (`scanTileInsert`, „Fenster offen“) and app alert (`alertReplyInsert`, „Ich komme“) in
  between, our logo on every shot, „KI-generiert“ on every frame, end card `sEnd`.
- Voices: narrator „Lukas German“, Ben „Kevin“, Mia „Simona“ (speakers `ben`, `mia` in `mixlib.py`).
- Build: `python3 ep8-regen/mix.py`, the frame extraction, then `node render-episode.mjs ep8-regen`.
  Output `ep8-regen/out/folge8-fenster-offen-regen.mp4` (30.6 s).
- Known: the sticker in shot c3 is the storyboard's design, not exactly the printed sticker.

## 67. Ad series episodes 2–5 from the owner's storyboards – realistic AI videos with talking characters (2026-12-03)

The owner's brief „ParkShield Advertising Episodes“ (five storyboards: Zugeparkt, Stadion, Batterie,
Abschleppen, Kratzer). Episode 1 „Zugeparkt“ is the existing `ep7-real` (same storyboard, §65). The owner chose
„all five, lower quality“ for a budget of about 50k ElevenLabs credits, so each episode has three Kling 2.5 Turbo
shots and one OmniHuman 1.5 lip-sync shot (about 37k credits for episodes 2–5).

| Episode | Folder | Output (`out/`, committed with `git add -f`) | Alert tile |
| ------- | ------ | -------------------------------------------- | ---------- |
| 2 Stadion | `ep9-stadion` | `folge2-stadion-fenster.mp4` | „Fenster / Schiebedach offen“ |
| 3 Batterie | `ep10-batterie` | `folge3-batterie-licht.mp4` | „Licht brennt noch“ (NFC tap shown) |
| 4 Abschleppen | `ep11-abschleppen` | `folge4-abschleppen.mp4` | „Abschleppen droht“ |
| 5 Kratzer | `ep12-kratzer` | `folge5-kratzer.mp4` | „Beschädigung / Parkschaden entdeckt“ |

- **One config:** `make-series.py` writes `mix.py`, `scene.html` (from `ep8-regen/scene.html`) and `.gitignore` of
  all four episodes; edit timings, subtitles, captions and insert texts there, not in the generated files.
- **Build:** `./extract-frames.sh <ep>` (clips → padded frames), `python3 make-series.py`, `cd <ep> && python3
  mix.py`, then from `marketing/ad-lena-max`: `FFMPEG=/usr/bin/ffmpeg node render-episode.mjs <ep>` (stills with
  `--still t1,t2`; `python3 sheet.py <ep> <out.jpg>` makes a contact sheet). The clips themselves are not in git
  (ElevenLabs flows `RM1WSfyclrwY7yfyI9vF`, `NOvm8MSa92B5tEjQgbgM`, `2InKvKvYFTGNs7kgGISa`,
  `RtTYqgt5yT9ffZZj3hNQ`).
- **Start frames:** storyboard panels cropped by `crop-storyboard.py` into `<ep>/ref/`, third-party logos blurred.
- **Brief rules kept:** our logo pill on every shot, the real German scan page and app screen, no test banner,
  no phone numbers, no club or supermarket branding, the towing episode only says Julia was informed in time
  (it never claims ParkShield stops a tow), end card with park-shield.de, „KI-generiert“ badge.
- **Known limits:** the sticker in the AI shots is the storyboard's design (English „Scan or Tap“), not the
  printed one; the AI phone in the NFC shot shows invented English text; small blurred patches where logos were;
  the stadium shot uses yellow/black fan colours without any emblem. Emma (episode 5) does not speak (no child
  voice in the library).

## 70. Folge 1 version 2: animated, talking characters (planned, 2026-12-04)

The owner sent `Folge1_Version2` (stylised 3D stills of Lena, Jonas and an old man, app screens in between) and
wants the characters to move and speak with emotions, **dialogue in German**. Not possible on 2026-12-04: 618
ElevenLabs credits left, Higgsfield 0. Plan with shots, German lines, tools and a 25–30k credit estimate:
`marketing/ad-lena-max/folge1-v2/animation-plan.md` (source video next to it). Start after the reset on
2026-12-18 21:40 UTC, when the owner says go. Meanwhile (owner: „do it now, your own way, even with 0 credits“) a
local version exists: `folge1-v2/out/folge1-v2-animiert.mp4`, made by `folge1-v2/tools/anim.py` (MediaPipe face
landmarks, optical-flow tracking, Wav2Lip lip-sync on the original voices after the owner found the first
hand-made mouth warp poor; no credits). The running shot (21.28–23.48 s): the legs now move as a 2D puppet cycle (`tools/legs2.py`, owner asked for moving legs);
a camera bounce alone had looked wrong to the owner. Fully natural running (knees, depth) still needs a video model
(cheapest ~1,457 credits, only 618 left until 2026-12-18).

## 69. Ad series episode 6 „Alarmanlage“ – new characters, realistic AI video (2026-12-04)

Owner request: ten more realistic episodes with new people and scenarios. ElevenLabs had about 13.6k credits left
(Starter plan, 90k credits per month, reset on **2026-12-18**), so the owner chose: **one episode now**, the next
ones after the reset. Episode 6 used about 12.5k credits (no storyboard this time, so four Gemini 3.1 Flash start
images, three Kling 2.5 Turbo shots, one OmniHuman 1.5 lip-sync shot, six voice lines).

| Episode | Folder | Output | Alert tile |
| ------- | ------ | ------ | ---------- |
| 6 Alarmanlage | `ep13-alarm` | `out/folge6-alarmanlage.mp4` (28.8 s) | „Alarmanlage ausgelöst“ |

- **Story:** Jonas (navy bomber jacket, voice „Felix“) parks in an old-town street and goes to dinner; his car alarm
  goes off; Leonie (red hair, olive parka, bicycle, voice „Paula“) scans the sticker and sends the alert; Jonas gets
  the push in the restaurant and thanks her at the car. Narrator „Lukas German“.
- **Real sticker:** the NFC sticker (`apps/web/public/images/sticker-nfc.svg`) is a reference image for the first
  frame, and the scan close-up's start frame has the real sticker composited onto the windshield
  (`ref/p3fix.png`), so the scan shot shows our design with `park-shield.de` (Kling softens the small print).
- **Generator:** `make-series.py` now takes episode names (`python3 make-series.py ep13-alarm`) and an `alarm`
  list per episode; `mixlib.car_alarm()` is the siren. The clips are 16:9, shown as a square crop (`aspect` 1).
  Flow `V1zZvFtpT3ZC9tYCpBqu`.
- **Cleaned:** the car's brand logo in shot 2 is tracked and blurred frame by frame (out/frames only, not in the
  clip); the plate shown is invented.
- **Next episodes (after 2026-12-18, about 9k credits each):** proposed to the owner: trunk open (Jonas/Leonie are
  taken, use new names), blocked car with an urgent appointment, flat tyre noticed by an older neighbour, „Bin
  gleich zurück“ status with „Ich warte“. Avoid alert types that are not tiles (there is no „Kofferraum offen“ tile:
  use the note field or „Fenster / Schiebedach offen“ only if it fits honestly).

## 68. Android notifications: no icon, tap opened nothing (2026-12-03)

Owner report from Android (Play Store build): the push („Testwarnung angekommen …“) showed a plain blue ring
instead of the ParkShield mark, and tapping it opened nothing.

- **Tap (server fix, works for every installed build):** `fcmBody` sent `android.notification.click_action =
  "PS_ALERT"` (the iOS category). On Android `click_action` is the intent action of the tap, and no activity of the
  app handles it, so the system had nothing to start. It is no longer sent on Android
  (`apps/api/src/providers/fcm.ts`); the tap starts the app and expo-notifications hands `{ alertId, kind }` to
  `handleResponse` (`apps/mobile/src/lib/push.ts`). iOS keeps the category (the „Ich komme“ action). Test in
  `sms-templates.test.ts`. **Deployed 2026-12-03:** test server `da71180` (22:46), CI green, production tag
  **`v1.0.10`** (`/v1/ready` 200, no errors). The owner's friend tested on a Xiaomi HyperOS tablet against
  production (still the old code at the time). **Verified the same evening:** after `v1.0.10` a tap on a new test
  alert opens the app on that tablet (HyperOS), no extra Xiaomi settings needed. If a tap ever still
  opens nothing there, look at HyperOS Autostart / background pop-up permissions next.
- **Icon (native, next Android build):** `expo-notifications` had no `icon`, so Android drew the full-bleed app
  icon's alpha. New `apps/mobile/assets/notification-icon.png` (96 × 96, white shield on transparent, cut from
  `android-icon-monochrome.png`) set as the plugin's `icon` (manifest
  `com.google.firebase.messaging.default_notification_icon` = `@drawable/notification_icon`, checked with
  `expo config --type introspect`). Reaches phones only with a new Android build (`production` profile, version
  1.2.0, which is already open on `main`); an EAS Update cannot change it.
- **Play testing track trap (same day):** an influencer installed the app from Google Play and landed on the
  **test server** (an old test account, signed in at once) because his address is on the internal-testing list,
  whose build 12 (`play-internal`, test server) outranks production build 10. Play gives every tester the highest
  versionCode of the tracks they are in. Owner removes him from the list; he reinstalls to get build 10. Keep store
  users off the internal-testing lists, or ship internal builds only to the team.
- **Android 1.2.0 (14) built (2026-12-04):** EAS `66b8e8f2` (profile `production`, `park-shield.de`, commit `e9b720d`).
  The first try, versionCode 13 (`8fa62023`), failed in `:app:lintVitalRelease`: the iOS locale keys of 1.1.0
  (`CFBundleDisplayName`, `NS*UsageDescription` in `locales/*.json`) were also written to Android `strings.xml`
  (ExtraTranslation). They now sit under `ios` in the JSON files (iOS output unchanged, Android none). Checked in the
  AAB: `notification_icon.png` in every density, `default_notification_icon` in the manifest, no `READ_MEDIA_*` /
  `READ_EXTERNAL_STORAGE`. **Uploaded 2026-12-04 as a production draft** in the Play Console (release „14 (1.2.0)“,
  de-DE notes „Neues ParkShield-Symbol in den Mitteilungen / Fehlerbehebungen und Verbesserungen“; the 75 MB AAB
  was dropped in by the owner, the Chrome extension uploads at most 10 MB). **Sent for review the same night**
  (Publishing overview: „Changes in review“, Production 14 (1.2.0) „Start full rollout“, quick checks first, Germany
  only, no device lost). **Approved and published 2026-12-04** (owner's go; Publishing overview „Last published on
  December 4, 2026“). Store build commit `e9b720d`. Testers on the internal track (build 12, test server) now get 14
  too (Play serves the highest versionCode), so their app talks to production; Play keeps „(Internal Beta)“ in the
  title while they are on the list. A test build that should stay on the test server needs a versionCode above
  the production one.

## 70. Social media links in the website footer (2026-12-04)

The owner created Instagram, TikTok and Facebook pages. `SOCIAL_LINKS` in `packages/shared/src/legal-content.ts`
(next to `COMPANY`) holds the three addresses: `instagram.com/parkshield.de`, `tiktok.com/@parkshield` and the
Facebook page's fixed address `facebook.com/profile.php?id=61596720374201` (the owner's share link redirects there).
`apps/web/components/social-links.tsx` draws „Folgen Sie uns“ / „Follow us“ with three round 48 px buttons (brand
marks from Simple Icons, CC0, in `currentColor`; hover turns them white on navy), `aria-label` „ParkShield auf
<Netzwerk>“, `rel="me noopener"`. In the footer (`site-chrome.tsx`) it sits right of the logo and tagline from 768 px
and below the tagline on phones, so it is on every page that has the footer. Plain links only: no embed, widget,
pixel or share button, so nothing reaches the networks until a visitor clicks (privacy policy unchanged). Checked
locally in DE and EN, desktop and 320 px (no horizontal scroll). i18n keys `common.siteFooter.followUs`,
`.socialLink`.

Deployed to the test server (`2a463d5`) and to production as tag **`v1.0.11`** (2026-12-04): `/v1/ready` 200,
the home page on `park-shield.de` carries all three links (`data-social` = instagram, tiktok, facebook), no errors in
the api, worker and web logs.

## 71. A4 print sheets for our own stock stickers (2026-12-04)

The owner prints the first in-house stickers at home: full-sheet A4 label paper (Cartridgeify multi-purpose
labels), a paper trimmer, round NFC tags, and a clear holder of his own that sits inside the windscreen (so the
paper label's back adhesive is no problem). Owner decision: **four stickers per A4 sheet**, ready to cut.

- `renderSheetPdf` in `apps/api/src/decal/pdf.ts`: A4, 2 × 2 cells of sticker + 3 mm bleed each, the cells
  touch, so one straight cut through the whole sheet along every trim line frees each sticker (cut marks in the
  margins on all trim lines, 2 mm away, 8 mm long); RGB for office printers; header with the serial range and
  „Blatt n von m“, the instruction to print at 100 % and a 50 mm line to check the scale. `sheetGrid` keeps
  ≥ 15 mm margin on every side and the stickers below the header (`decal.test.ts`).
- API: `GET /ops/v1/batches/:id/print.pdf?sheet=a4` (with `format=80x50` for the landscape sticker), file
  `…-a4.pdf` / `…-80x50-a4.pdf`, in-house stock only (`sheet_inhouse_only`), audit `batch.print_file` records the
  sheet. Ops „Aufkleber-Lager“: two more links per batch, „A4-Bogen 80 × 80 mm, 4 pro Blatt (PDF)“ and
  „A4-Bogen 80 × 50 mm, 4 pro Blatt (PDF)“.
- Ten stickers make three sheets (4 + 4 + 2).

Deployed to the test server (`56b0a9f`, CI green) and to production as tag **`v1.0.12`** (2026-12-04): `/v1/ready`
200, the new code in the `ops-api` container, no errors in the logs.

## 72. Runbook: making our own QR + NFC stickers (2026-12-04)

The chain after §71 as one checklist for whoever produces stickers: [`runbooks/sticker-production.md`](runbooks/sticker-production.md)
(batch → A4 print at 100 % with the 50 mm check → cutting on the trimmer in the order inner edges, outer edge, last edge by
measuring → NFC tag on the back → write, check, lock → `fulfillment.mode = from_stock` and the low-stock warning → pack by
scanning the QR code → „Als versendet markieren“). Owner state the same day: the first A4 sheet with four 80 × 80 stickers
printed on the label paper; size and look approved. Next: cut, NFC tags, programme and lock the chips in ops. No code change.

## 73. New 80 × 80 look of the stock sticker (2026-12-07)

The owner agreed the new 80 × 80 mm design with the print partners (picture sent in chat) and wants it as the
default in ops, also for the stock printed at home. `layoutStockSticker` (80 × 80, `apps/api/src/decal/stock-sticker.ts`):
a white band on top with a tall black „FAHRER KONTAKTIEREN“ (Helvetica-Bold stretched 1.75× upwards; new optional
`stretch` on text primitives, drawn by the PDF and SVG renderers), a strip of the blue frame, then a white panel
with the QR code on the left (30 mm, ≥ 4 modules quiet zone), a divider and the right column: mark + „ParkShield“,
a yellow bar, the NFC waves, „NFC“, the blue „Handy anhalten“ pill, „Ohne App · anonym“ and the serial; the curved
light-blue/navy footer with globe + domain. The fixed sentence „ParkShield verlangt nie eine Zahlung“ stays small
under the domain (SC-15 requires it on the decal; the owner's picture had no room for it). The phone icon of the
old design is gone. Used by every 80 × 80 file: the per-sticker print file for print partners and the A4 sheets
(§71). 80 × 50 is unchanged. `decal.test.ts` (QR decodes, safe area, no overlap of the QR) passes unchanged.

CI first failed on a new npm advisory (engine.io < 6.6.13, GHSA-c8pq-854x-25q2, used by the live chat); the lockfile
now has 6.6.13 (`4afa93a`). Deployed to the test server (`4afa93a`, CI green) and to production as tag **`v1.0.13`**
(2026-12-07): `/v1/ready` 200, the new layout in the `ops-api` container, no errors in the logs.

## 74. Store coupons — investigation and draft architecture (2026-12-09)

Owner PDF „Coupon & Promotion Management“ plus the owner's brief: keep App First (no website checkout), Ops is the
only management interface, purchases stay in the App Store / Google Play through RevenueCat, tiers 25/50/75 % for
Annual and Lifetime (29,99 €), first year only. Findings, platform facts (Apple offer codes now also for
non-consumables, ASC API for custom codes, promotional offers not for new customers, 3.1.1 risk of hidden cheaper
products; Play developer-determined offers; RevenueCat without Play one-time offers), three approaches, store and
RevenueCat set-up, DB, backend, UI and tests: [`superpowers/specs/2026-12-09-store-coupons-design.md`](superpowers/specs/2026-12-09-store-coupons-design.md).
Same day: the owner chose **approach 1** (one ParkShield coupon; native Apple offer codes on iOS through the ASC API;
Play developer-determined offers for Annual; discounted Lifetime products on Android; no hidden products on iOS; no
website checkout) and the tiers (Annual 25/50 %, Annual 75 % off by default, Lifetime 25/50/75 %, each switchable in
Ops). The design file now holds the decisions, the answers to the open questions, a margin table and the staging
proof of concept (§13 there: P0 App Review question, P1 tier-25 store set-up, P2 test-only code, P3 sandbox runs,
P4 report). **Next: the PoC; it needs the owner's App Store Connect API key and the store set-up first. No code
changed.** Trap noted there: every Play coupon offer needs the tag `rc-ignore-offer` before activation, or
RevenueCat's SDK applies it to everyone.

## 75. Store coupons — PoC step P1: tier 25 set up in the stores (2026-12-09)

Done from the owner's Mac (Chrome) with the owner's authorization. Nothing is live for customers: no coupon code
exists, the Play items are drafts, the RevenueCat offering `default` is unchanged, no app build, no price change.

| Where | What | State |
| --- | --- | --- |
| App Store Connect, `parkshield_yearly` | Offer code offer „Coupon 25 Annual“: pay up front, 1 year, **14,99 €**, Germany only, eligibility new + expired subscribers, „only this offer code“ (no stacking with an intro offer), auto-renew at 19,99 € | created, 0 codes; 10 sandbox codes (expire 2026-12-31) |
| App Store Connect, `parkshield_lifetime` | IAP offer code offer „Coupon 25 Lifetime“: paid **22,49 €**, Germany only, eligibility never purchased + purchased more than 30 days ago | created, 0 codes; 10 sandbox codes (expire 2026-12-31) |
| App Store Connect, API | Team key „ParkShield Coupons Prod“, role **App Manager** (lowest role that manages offer codes; a team key reaches every app of the team) | key created and downloaded once; **not yet on the server** (below) |
| Play, `parkshield_yearly` › `yearly` | Offer `coupon-25`: developer-determined, single payment 1 year **14,99 €**, tags `rc-ignore-offer` + `ps-coupon-25` | **Draft** (not activated) |
| Play, one-time products | `parkshield_lifetime_c25` (purchase option `lifetime`, backwards compatible), tag `ps-coupon-25`, Germany only (new countries off) | **Draft**, price **21,99 €** (see findings) |
| RevenueCat | Product `parkshield_lifetime_c25` (Play, non-consumable) attached to entitlement `parkshield_pro`; in no offering | created |

Findings for P4 (design §13):

1. **Apple has real sandbox codes** per offer („Sandbox Codes“, one-time use, up to 1,000 per batch): staging tests
   need no production custom code. They **count against the app's offer-code quota**, which App Store Connect shows
   as **10,000 codes per quarter** for this app (corrected 2026-12-09: that was only the sandbox-code quota; the production quota is 1,000,000 per quarter, so the design's assumption holds) — the „unlimited“ coupon
   with 25,000-code batches (§6) does not fit; batch size and quota handling must be redesigned.
2. **Pay up front for 1 year** exists for subscription offer codes (no fallback needed). 14,99 € and 22,49 € are
   Apple price points.
3. **Google Play charms one-time product prices to ,99 in Germany and takes prices net of VAT** (19 % is added):
   22,49 € is impossible, the console made 21,99 € (≈ 26,7 % off); 22,99 € (≈ 23,3 %) is the other neighbour.
   Subscription offers accepted 14,99 € (net 12,60). **Owner decision needed:** Android Lifetime 25 % = 21,99 €
   or 22,99 € (Apple: 22,49 €; the Apple offer cannot be edited, only replaced).
4. **Google 15 % on one-time products:** subscriptions are 15 % anyway; the Play Console of the organisation account
   shows no „account group / service fee“ page, so the 15 % enrolment for Lifetime could not be confirmed there.
   **Apple Small Business Program:** the developer page still shows the enrolment form for the account holder
   (Andrew Bekhiet), so the account is most likely **not enrolled** (30 % instead of 15 %). Enrolment is the account
   holder's own submission.
5. The App Store Connect team also holds two other apps (FPL Copilot, Defaeyat): an App Manager team key can touch
   them too. Stricter option: a separate App Store Connect user with access to ParkShield only and an individual key.

**Server set-up still open:** the SSH call to production was refused by the agent's safety check, so the owner runs
`infra/single/set-asc-key.sh` (new): it copies the `.p8` to production only (refuses the test server and any
`server.env` without `APP_ENV=production`), writes `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_APP_ID`, `ASC_PRIVATE_KEY`
(one line, `\n`-escaped), shreds the copy, keeps `server.env.bak-asc`, restarts nothing (no code reads `ASC_*` yet)
and checks the key with one signed read-only `GET /v1/apps/<id>` (prints HTTP status and bundle id only). Then
delete the local `.p8` (`rm -P`) and `server.env.bak-asc` on the server.

**Still open in the PoC:** P0 App Review question (draft in design §13; sending it is the owner's call); activating
the Play offer and product for license testers (customer-visible in principle — the owner's approval); P2 test-only
code (RevenueCat event logging, ASC custom-code script, hidden dev screen in `preview` builds); P3 device runs.

**Owner decisions the same day (2026-12-09, after §75 above):**

- Android Lifetime 25 % = **21,99 €** (Play's charmed price; Apple stays 22,49 €).
- **Every coupon has a limit** (no „unlimited“); design §1, §6 and §9 updated (`promo.apple_quota_per_quarter`).
- **Play items activated** on the owner's instruction: offer `coupon-25` (Active, tags `rc-ignore-offer` +
  `ps-coupon-25`, developer-determined, so the live app 1.2.0 never picks it) and `parkshield_lifetime_c25`
  (purchase option `lifetime` Active, Germany only, 21,99 €). Not in any RevenueCat offering.
- **App Review question (3.1.1):** the owner asked to send it. Not possible yet: the „Contact the App Review Team“
  form has no topic for guideline questions („technical question“ goes to a code-level TSI, „App Store Connect“
  to Developer Support), and both App Review appointments (Meet with Apple, 15–16 and 17–18 December) are full.
  Next: book the next App Review appointment when slots open, or put the explanation into the review notes of
  the first build that contains the coupon field.
- **Small Business Program:** the owner says it is enrolled. The browser sees one team only (Andrew Bekhiet,
  individual, the team that owns ParkShield, FPL Copilot and Defaeyat). If that team is the enrolled one,
  ParkShield is already covered and nothing moves. If another account was enrolled, moving ParkShield there is an
  App Store **app transfer** (account holders of both teams; RevenueCat, push keys, universal links
  `APP_IOS_TEAM_ID`, EAS credentials, offer codes and the ASC key all change) — to decide after confirming which
  account was enrolled.
- **ParkShield-only API access:** replace the team key with a separate App Store Connect user that sees only
  ParkShield (role App Manager) and an individual key of that user; then revoke the team key. Blocked: App Store
  Connect asks to sign in again before „Users and Access“ opens (owner, 2FA), and the new user needs an e-mail
  address that becomes its Apple Account.
- **ParkShield-only user invited (2026-12-09):** App Store Connect user „ParkShield API“, role App Manager, app
  access **ParkShield only**, „Generate Individual API Keys“ on. The invitation is pending; the owner accepts it
  (creates or signs in to that Apple Account with 2FA), then the individual key is generated while signed in as
  that user and goes to production with `set-asc-key.sh`; after the check passes, the team key is revoked.
- **Final (owner, 2026-12-09): keep the team key** „ParkShield Coupons Prod“ (App Manager). The owner puts it on
  production with `set-asc-key.sh`; the invited „ParkShield API“ user is not needed; its pending invitation was
  deleted the same day (Users and Access lists the three earlier users only).
- **Key on production (2026-12-09):** `set-asc-key.sh` run on the owner's instruction: `ASC_*` (4 variables) in
  production `server.env` (mode 600), check `HTTP 200 bundleId=de.parkshield.app`, the server copy shredded,
  `server.env.bak-asc` removed, the local `.p8` deleted with `rm -P`. No service restarted (no code reads `ASC_*`
  yet). The test server has no ASC key (by design).

### 75a. PoC step P2: test-only code and the ASC API check (2026-12-09)

Owner decisions: the 3.1.1 explanation goes into the **App Review notes** of the first build with the coupon field
(no separate question); the Small Business Program enrolment is **Andrew's team**, i.e. the team that owns
ParkShield, so the app is covered and nothing moves (15 % takes effect 15 days after the fiscal month of approval).

- **ASC API works end to end** (`infra/single/asc-coupon-probe.sh list|probe root@<production>`, runs
  `asc-coupon-probe.mjs` in the production `api` container): lists both offers (`GET
  /v1/subscriptions/<id>/offerCodes`, `GET /v2/inAppPurchases/<id>/offerCodes`), created one custom code per
  offer (`POST /v1/subscriptionOfferCodeCustomCodes` and `/v1/inAppPurchaseOfferCodeCustomCodes`, HTTP 201) and
  deactivated it at once (`PATCH …`, HTTP 200). **Finding:** `numberOfCodes` of a custom code must be one of
  **500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 20000, 25000** — Apple's limit is coarse; our server's
  `max_redemptions` is the real limit and the Apple batch is the next allowed size above it. The probe used two
  batches of 500 (deactivated, codes start with `PSPOC`).
- **RevenueCat probe log** (`couponProbe()` in `billing/store-sync.service.ts`, test environments only): every
  new webhook event logs `revenuecat coupon probe` with event type, store, environment, product id,
  `offer_code`, `presented_offering_id`, period type, price and currency — no user or transaction id. Read it on
  the test server with `docker compose logs api | grep "coupon probe"`.
- **Hidden app screen** `apps/mobile/src/app/coupon-poc.tsx` (+ `src/lib/coupon-poc.ts`), opened with
  `parkshield://coupon-poc`, shown only when the app talks to `test.park-shield.de` or in development. Android:
  lists all options of `parkshield_yearly` (expect the base plan and `coupon-25` with its tags), buys `coupon-25`
  (`purchaseSubscriptionOption`) and `parkshield_lifetime_c25` (`purchaseStoreProduct`). iOS: Apple's offer-code
  sheet (`presentCodeRedemptionSheet`, takes the sandbox codes) and Apple's redemption URL. Each purchase stores
  the consent proof first (`/v1/billing/store/prepare`, current text versions), then `/v1/billing/store/sync` and
  shows the server status and the store entitlements.

Next (P3, owner on devices): deploy the API change to the test server, publish the app part as EAS Update to
`preview`, then buy on Android as license tester and redeem a sandbox code on the TestFlight build; read the probe
log; check that the store app 1.2.0 still shows 19,99 € / 29,99 €.

**Deployed 2026-12-09:** test server runs `f7e903b`; a RevenueCat „Send test event“ to the test-server webhook
logged `revenuecat coupon probe` (`TEST`, `SANDBOX`, no user id). The app part is published as EAS Update to
`preview` (Android `1052a677-…`, iOS `ef0f8749-…`, runtime **1.2.0**). **No test build has runtime 1.2.0 yet**
(test builds: `preview` / `play-internal` / `testflight` are all 1.0.0; 1.2.0 exists only as store builds), so
the screen reaches a device only after a new `play-internal` (Android, installed from Play internal testing so
license-tester purchases work) and `testflight` (iOS) build of 1.2.0.

**Test builds 1.2.0 (2026-12-09)** for PoC P3, both against the test server, channel `preview`: Android
`play-internal` versionCode **15** (EAS `ec670724`, AAB to be uploaded by hand: Play Console → Testing → Internal
testing → Create new release) and iOS `testflight` build **12** (EAS `6d80a1fb`, built on EAS with the Firebase
secret file, `eas submit --profile testflight` scheduled as submission `20f84e89`). They load the EAS Update with
`parkshield://coupon-poc`.

### 75b. PoC step P3 on Android: both tier-25 purchases pass end to end (2026-12-09)

Run by the agent on the owner's Galaxy S25 over USB (`adb`), with the owner's approval of each step. Play internal
testing release **1.2.0 (15)** (AAB uploaded by the owner) installed from Play (installer `com.android.vending`), EAS
Update `preview` applied, new test account on `test.park-shield.de` (Gmail +alias, name „Coupon PocTest“, test
address, the owner verified the mobile number himself).

| Check | Result |
| --- | --- |
| Normal paywall (no coupon) | **€19.99 / Jahr** and **€29.99 einmalig**: the active offer `coupon-25` is **not** picked by RevenueCat (`rc-ignore-offer` works) |
| `parkshield_yearly` options in the SDK | `yearly:coupon-25` (tags `ps-coupon-25`, `rc-ignore-offer`, €14.99 / 1 year → €19.99 / 1 year) and `yearly` (no tags, €19.99) |
| Buy `yearly:coupon-25` (`purchaseSubscriptionOption`) | Play sheet „Test card, always approves“, €14.99 first period then €19.99; store entitlement `parkshield_pro` from `parkshield_yearly` (renews); server sync **active** |
| Webhook (probe log) | `INITIAL_PURCHASE`, `PLAY_STORE`, `SANDBOX`, product `parkshield_yearly:yearly`, **`offerCode: "coupon-25"`**, `periodType: INTRO`, `priceInPurchasedCurrency: 14.99 EUR` (`price` 16.28 is USD) |
| DB row | `play_store`, `year`, `parkshield_yearly`, `store_price_cents` **1499** |
| Buy `parkshield_lifetime_c25` (`purchaseStoreProduct`) | Play's own „Review and agree“ (immediate performance, loss of withdrawal right) first, then €21.99 test order; entitlement from `parkshield_lifetime_c25`; server **active** |
| Webhook | `NON_RENEWING_PURCHASE`, product `parkshield_lifetime_c25`, `offerCode: null`, 21.99 EUR |
| DB row | `play_store`, `lifetime`, `parkshield_lifetime_c25`, `store_price_cents` **2199**; the yearly row was set `expired` (existing Lifetime-upgrade behaviour) |

Findings for P4:

1. **Play attribution works without a reservation:** the webhook's `offer_code` carries the Play offer id
   (`coupon-25`) on the initial purchase; Lifetime is identified by its product id. The design's matching order
   (offer code → product → reservation) holds on Android. Renewals at the full price still to be checked in the
   sandbox (30-min periods: the next events should show `periodType: NORMAL`, 19.99).
2. RevenueCat's `price` is USD; use `price_in_purchased_currency` + `currency` for revenue and commission.
3. `/v1/billing/store/prepare` answered `already_subscribed` before the Lifetime purchase (the PoC screen buys
   anyway). The real coupon flow must keep that gate (or allow the Annual → Lifetime upgrade on purpose).
4. Play shows its own withdrawal-consent dialog for one-time products in addition to ours.

Clean-up: the sandbox yearly keeps renewing every 30 min until Play ends it (max. 6 renewals); the Lifetime c25
stays owned by the owner's tester account — refund it in Play Console (Order management) before re-testing.

Still open in P3: **iOS** (TestFlight build 12, Apple sandbox code in the offer-code sheet) on the owner's iPhone.

### 75c. PoC step P3 on iOS: Annual offer code passes, Lifetime blocked by an earlier purchase (2026-12-09)

TestFlight build **1.2.0 (12)** (processed, in the internal group „Team (Expo)“) on the owner's iPhone, signed in to a
test-server account, PoC screen opened with `parkshield://coupon-poc`, Apple's offer-code sheet
(`presentCodeRedemptionSheet`) with **sandbox codes** downloaded from App Store Connect (10 per offer; the
remaining 9 + 9 are in the owner's Downloads folder, one-time use, expire 2026-12-31).

| Check | Result |
| --- | --- |
| Normal paywall | no coupon field (expected: the field is part of the full implementation) |
| Sandbox code in TestFlight | **accepted** by Apple's sheet (sandbox codes work in TestFlight builds, no development build needed) |
| Annual 25 % | redeemed; webhook `INITIAL_PURCHASE`, `APP_STORE`, `SANDBOX`, product `parkshield_yearly`, **`offerCode: "Coupon 25 Annual"`**, `periodType: NORMAL`, `priceInPurchasedCurrency: 14.99 EUR` |
| Lifetime 25 % | **refused by Apple: „already bought“** — the owner's Apple Account already owns `parkshield_lifetime` (full price, bought in earlier TestFlight tests); a non-consumable is never sold twice to one Apple Account |
| DB | at the first RevenueCat login a `TRANSFER` moved that old Lifetime to the new account: one row `app_store`, `lifetime`, `parkshield_lifetime`, 2999, active; the Annual coupon purchase therefore created no second row (Lifetime wins, existing behaviour) |

Findings for P4:

1. **Apple reports the offer, not the code:** RevenueCat's `offer_code` for an App Store offer code is the offer's
   **reference name** („Coupon 25 Annual“), not the code the customer typed (RevenueCat: it is Apple's
   `offerIdentifier`; StoreKit and the App Store Server API expose the same). On iOS the webhook identifies the
   **tier**, never the ParkShield coupon. Attribution of a single coupon (influencer, campaign, commission) on iOS
   must come from the server-side **reservation** (user + offer + time window + price), which the design already
   has as a fallback — on iOS it becomes the primary match. Name every Apple offer with a stable machine id
   (e.g. `ps-coupon-25-annual`) because that string is what the webhook carries. Play reports the offer id
   (`coupon-25`), also tier-level only.
2. `periodType` differs: Play `INTRO`, Apple `NORMAL` (pay up front offer code); do not rely on it.
3. Lifetime offer code still untested on iOS: needs an Apple Account that never bought `parkshield_lifetime`
   (e.g. another internal tester of „Team (Expo)“). Real customers who own Lifetime cannot use a Lifetime coupon
   anyway, which is the intended result.
4. RevenueCat's transfer of an Apple Account's purchases to a new app user happens at the first SDK login; a
   coupon reservation of the new user must not be matched to a transferred old purchase (match only
   `INITIAL_PURCHASE` / `NON_RENEWING_PURCHASE` events inside the reservation window).

### 75d. PoC step P4: report written, recommendation „go“ (2026-12-09)

Report in the design doc §14 (`docs/superpowers/specs/2026-12-09-store-coupons-design.md`); §3 and §5 updated.
Main change: the webhook's `offer_code` names the **tier offer** on both platforms (never our coupon code), so the
server-side **reservation** is the primary match. Owner decisions needed before the full build: one Apple custom
code per tier and term (recommended, saves quota; corrected 2026-12-09: production quota is 1,000,000 per quarter) or per coupon; iOS flow with Apple's
in-app sheet and a code to copy (recommended for the first release, proven in the PoC) or the redemption URL
(unproven until production). Not verified: iOS Lifetime offer code (tester's Apple Account already owns
Lifetime), the iOS renewal, App Review answer. **Play renewal verified the same evening:** the first sandbox
`RENEWAL` of the coupon purchase came at 19,99 € with an empty `offer_code`.

Owner decision (2026-12-09, after the report): **one Apple custom code per tier and term**, shared by all coupons
of the tier (design §5, §6, §9, §10 updated: batches of 1000 topped up at 80 %, quarterly quota, „Code ersetzen“
and a leak alert). Next decision: iOS flow (Apple's in-app sheet with the code to copy, or the redemption URL).

Owner decision (2026-12-09): the iOS coupon flow uses **Apple's in-app offer-code sheet** with the tier code shown
and copied to the clipboard (design §11), not the redemption URL. All design decisions for the full build are now
taken; next: the implementation plan.

### 75e. Implementation plan written (2026-12-09)

`docs/superpowers/plans/2026-12-09-store-coupons.md`: 11 tasks (migration and settings, pure rules, App Store
Connect adapter, per-tier Apple codes with sweep, check/release/campaign API, matching and refunds, ops API, ops
UI, app flow in **1.3.0** (`expo-clipboard` is a native module), campaign page, release preparation). Everything
behind `promo.store_enabled` (off). On the test server iOS uses Apple sandbox codes entered in Ops (test
environments only). Waiting for the owner's review of the plan and the choice of execution method.


### 76. Store coupons build (2026-12-09)

- Task 1 done: migration `20261218000000_store_coupons.sql` (tables `promo_tiers`, `promo_store_codes`,
  `promo_reservations`, `promo_link_clicks`; new columns on `promo_codes` and `promo_redemptions`, whose primary
  key moved from `(promo_code_id, subscription_id)` to a new `id`), regenerated Kysely types, nine `promo.*`
  settings (`promo.store_enabled` off) and the rate limits `promo.check_user` and `promo.public_ip`. Tiers 25 and
  50 are enabled for both terms, 75 stays off. The Apple quota default is 1,000,000 per quarter.
- Task 2 done: pure coupon rules in `apps/api/src/promo/rules.ts` (`evaluateCoupon`, `normalizeCode`, money
  helpers, Apple batch sizes and top-up, `quarterOf` in UTC, `tierOfPurchase`, `pickReservation`) with unit tests
  (`rules.test.ts`, no database). `validUntil` is exclusive, `validFrom` inclusive; disabled tiers still match a
  purchase.
- Task 3 done: App Store Connect custom-code adapter `apps/api/src/providers/app-store-connect.ts` (`AscCodes`,
  `FakeAppStoreCodes`, `DisabledAppStoreCodes`) behind the port `APP_STORE_CODES` (`ports.ts`, wired in
  `providers.module.ts`). New optional env `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY` (one line, `\n`
  escapes), `ASC_APP_ID`, `ASC_SUBSCRIPTION_ID`, `ASC_IAP_ID`. Production without `ASC_KEY_ID` starts and gets the
  disabled adapter (`fakeProviders().asc` is excluded from the „missing provider keys“ check in `loadEnv`).
- Task 4 done: `apps/api/src/promo/apple-codes.service.ts` (`AppleCodesService`: `currentCode`, `sweep`, `replace`,
  `status`), registered through `promoProviders` (`promo/promo.module.ts`, added to `domainProviders` because
  `SettingsService` is per app, not global) and the worker job `promo.apple_codes` (every 10 min). One code per tier:
  `PS` + `A`/`L` + pct + 10 Crockford characters, 90 days, topped up at `promo.apple_topup_ratio_pct`, rotated 14 days
  before the end, quota per quarter over all tiers (log `promo apple quota exhausted`). Rows with `apple_code_id`
  `manual:…` (sandbox codes from Ops) win and are one-time use. `replace` audits `promo.apple_code_replace`.
- **Task 5, customer check (API):** `POST /v1/billing/promo/check` (`{code, platform}`; 409 `{error}` for every
  `PromoError` and `already_subscribed`; 429 from `promo.check_user`) and `POST /v1/billing/promo/release`
  (idempotent) in `promo/promo.controller.ts`, logic in `promo/promo-check.service.ts` (in `promoProviders`).
  The check runs in one transaction with `SELECT … FOR UPDATE` on the coupon row: `taken` = redemptions + live
  reservations of other users; a pass reserves one row per offered term (`promo.reservation_minutes`), releases the
  customer's other live reservations and upserts this coupon's. iOS offers a term only when
  `AppleCodesService.currentCode` exists; Android reads the tier's `play_option_tag` / `play_product_id`.
  `GET /v1/promo/public/:code` (public, `promo.public_ip`, registry entry) returns `{code, pct, terms}` or 404
  `promo_invalid` and counts one anonymous click per UTC day. `GET /v1/app/config` now has `couponsEnabled`.
- **Task 6, matching store purchases:** the RevenueCat webhook puts `hint.purchase` (`purchaseOf()` in
  `billing/store-sync.service.ts`: store, product, `offer_code`, `price_in_purchased_currency`, currency,
  `purchased_at_ms`) into the `store.sync` job, only for `INITIAL_PURCHASE` and `NON_RENEWING_PURCHASE` on
  `APP_STORE` / `PLAY_STORE`. After the sync transaction has committed, `sync()` queues `promo.match`
  (`{subscriptionId, userId, …purchase}`) and, on a refund, `promo.refund` (`{subscriptionId}`); a failing insert is
  logged and swallowed, so a coupon problem never fails, delays or repeats the sync. `promo/promo-match.service.ts`
  (`PromoMatchService`, worker topics in `worker.bootstrap.ts`): tier from `tierOfPurchase`, the newest claimable
  reservation of that user, term, platform and tier (`pickReservation`, `promo.match_grace_minutes` after expiry),
  one redemption per subscription (`ON CONFLICT (subscription_id) DO NOTHING`, advisory lock shared with `refund`),
  `match` `reservation` (reservation → `purchased`, commission from the partner's `commission_pct`) or
  `unattributed` (no coupon, commission 0); proceeds and commission only for EUR. A purchase whose product is not
  the contract's product (e.g. the account already owns Lifetime) is skipped with a warning. `refund` sets
  `refunded_at` once; a match after the refund copies `subscriptions.refunded_at`. Leak alert: the log line
  `promo leak alert` `{term, pct, platform, count}` once per UTC day (Valkey `promo:leak:…` NX, 48 h) when the day's
  unattributed redemptions of a tier and platform reach `promo.leak_alert_count`. Contract confirmation (mail and
  PDF) of a store Annual below `prices.store_year_cents`: „14,99 € im ersten Jahr inkl. MwSt., danach 19,99 € pro
  Jahr“ / „€14.99 for the first year incl. VAT, then €19.99 per year“ (`firstYearLine`, mail value `firstYear`);
  full-price confirmations are unchanged.
- **Task 7, ops API:** `OpsPromoController` / new `OpsPromoTiersController` (`ops/ops-back-office.controller.ts`),
  logic in `ops/promo.service.ts`, all `promo.manage`. Store coupons: `POST /ops/v1/promo-codes/store` (random
  8-character Crockford code when `code` is missing; errors `promo_exists`, `code_format`, `partner_not_found`,
  `dates_order`), `PATCH /ops/v1/promo-codes/:id` (`limit_below_used`, `not_store_coupon`), `POST …/:id/activate`,
  `…/deactivate` (store coupons also set `deactivated_at` and release live reservations), `GET …/:id/stats`
  (refunded rows count as `refunded` and are left out of the money sums; `redemptions`, `byTerm`, `byPlatform` count
  all rows), `GET …/:id/redemptions.csv` (semicolon, no user column, amounts in euros with a decimal comma, UTC
  days). List rows gain `channel, tierPct, terms, validFrom, campaign, onePerCustomer, newCustomersOnly, reserved`.
  Tiers: `GET /ops/v1/promo-tiers`, `PATCH …/:term/:pct` (`{enabled}`), `POST …/replace-code`, and in test
  environments only `POST …/manual-code` (404 in production; code stored encrypted, never audited). Audit actions:
  `promo.create/update/activate/deactivate/read/export/tier/apple_code_manual` (+ the existing
  `promo.apple_code_replace`). Tests: `ops/promo-store.test.ts`.
- **Task 8, ops UI `/gutscheine`:** `apps/ops/app/gutscheine` (`promos.tsx` list with filters code / status / partner /
  campaign / tier and the „Neuer Store-Gutschein“ form, `tiers.tsx` tier panel, `[id]/detail.tsx` detail with figures,
  edit, activate / deactivate, CSV link, campaign link `https://park-shield.de/g/<CODE>` + QR code made in the browser
  with `qrcode` (new dependency of `apps/ops`)). Old Stripe coupons are listed read only (the Stripe create form and the
  „Beenden“ button are gone; `e2e/tests/sprint10.spec.ts` now creates its Stripe coupon through the ops API). Tier panel:
  on/off switch, Apple code state, quarter quota, warning from `promo.leak_alert_count` (the tiers API now also returns
  `leakAlertCount`), „Code ersetzen“ with a confirmation, and „Sandbox-Code eintragen“ only where `NODE_ENV !== production`
  or `APP_ENV=ci`. Texts: `opsPromo.*` (the existing namespace), API error codes as `opsPromo.err_<code>`. `inactive` now
  reads „inaktiv“. E2E: `e2e/tests/store-coupons.spec.ts`.
- **Task 9, app coupon flow (app 1.3.0):** `apps/mobile` `version` is `1.3.0` (native module `expo-clipboard`, so the
  runtime version changes and 1.2.0 installs never load this JavaScript). `src/lib/coupons.ts` (`checkCoupon`,
  `releaseCoupon`, `buyCoupon`, `storePriceOf`, `copyAppleCode`, `setPendingCoupon` / `takePendingCoupon`),
  `src/components/coupon-field.tsx` (link „Gutscheincode?“, check, applied chip with price lines, „Entfernen“; renders
  nothing unless `GET /v1/app/config` says `couponsEnabled`) and the integration in `CheckoutForm`
  (`components/subscription.tsx`, store builds only; the Stripe promo field is untouched). Android shows the store's
  own price string of the coupon's option / product (Play rounds), iOS the server's `priceCents`; an iOS coupon shows
  Apple's code (copied) and „Weiter zu Apple“ before the redemption sheet, then the usual `store/sync` polling. A term
  the coupon does not offer is bought at the normal price. Leaving the paywall releases the reservation. Link
  `/app/gutschein/<CODE>` (`src/app/app/gutschein/[code].tsx`) keeps the code in memory and opens `/tarif`; the AASA
  file has the new path (Android's `/app` prefix already covers it). App texts are `coupon*` and `promo_*` in
  `src/lib/i18n.ts` (both languages). The PoC screen and helper (`coupon-poc`) are deleted. Needs a new EAS build.
- **Task 10 (campaign page):** `/g/<CODE>` (`apps/web/app/g/[code]`, server-rendered, `force-dynamic`, `noindex`, no
  cookies) calls `GET /v1/promo/public/:code` through `publicCoupon()` (`lib/api-server.ts`, no cookies forwarded, no
  cache: one anonymous click per visit). Shows the code with a copy button, „{pct} % Rabatt auf ParkShield“, the terms,
  the store badges and „In der App öffnen“ (`https://park-shield.de/app/gutschein/<CODE>`); unknown, inactive or
  kill-switch-off coupons show „Diesen Gutschein gibt es nicht.“ with the badges. Texts `campaign.*`, `meta.campaign`.
  Caddy: `/g/*` added to the `@website` list of the public `park-shield.de` block in `infra/single/Caddyfile` (the test
  host keeps it behind basic auth; `Caddyfile.production` proxies everything to the web app, no change). E2E uses its
  own code `E2EC25` (the ops tests use `E2E25` in parallel) and switches `promo.store_enabled` on through the ops API,
  restoring it afterwards; the AASA check only asserts the path when `APP_IOS_TEAM_ID` is set (empty file in dev).
- **Task 11 (release preparation, no code):** App Review notes for 1.3.0 (`docs/store-listing.md`), the lawyer
  section `LEGAL_REVIEW.md` §19, the coupon test cases `docs/test-guide.md` §12b, the Apple quota correction in the
  design and in §75 (production offer-code quota is **1,000,000 per quarter**; the 10,000 was only the sandbox-code
  quota).

#### 76a. Summary, rulings, store set-up, deploy order and open items

**What was built (11 tasks, all behind `promo.store_enabled`, off by default on both servers; nothing is deployed to
production yet):** migration `20261218000000_store_coupons` and settings (T1); pure rules `promo/rules.ts` (T2);
App Store Connect custom-code adapter (T3); per-tier Apple codes with sweep (T4); customer check / release /
public campaign API (T5); matching of store purchases, refunds, leak alert, first-year line in the contract
confirmation (T6); ops API (T7); ops UI `/gutscheine` (T8); app flow in **1.3.0** (T9); campaign page `/g/<CODE>`
(T10); this documentation (T11). Details per task are the bullets above.

**Rulings (ledger):** (1) tiers 25 and 50 enabled for Annual and Lifetime, tier 75 seeded off; enabling a tier is one
toggle in Ops. (2) Play charms one-time prices to ,99: Lifetime 75 on Android is 6,99 € (Apple 7,49 €), Lifetime 50
14,99 €, Lifetime 25 21,99 € (Apple 22,49 €); Annual 50 = 9,99 €, Annual 75 = 4,99 € on both stores. (3)
`promo.apple_quota_per_quarter` default 1,000,000 (corrected 2026-12-09: the 10,000 seen in the PoC is only the
sandbox-code quota). Apple custom codes accept `expirationDate` (proven on production) and only the batch sizes 500
… 25000 listed in `rules.ts`.

**Store set-up (done 2026-12-09 by the agent on the owner's instruction „add all other coupons“):**
App Store Connect: „Coupon 50 Annual“ 9,99 € and „Coupon 75 Annual“ 4,99 € (pay up front, 1 year, Germany, new +
expired subscribers), „Coupon 50 Lifetime“ 14,99 € and „Coupon 75 Lifetime“ 7,49 € (never purchased + purchased
more than 30 days ago). Google Play: offers `coupon-50` (9,99 €) and `coupon-75` (4,99 €) Active with tags
`rc-ignore-offer` + `ps-coupon-50` / `ps-coupon-75`, developer-determined; products `parkshield_lifetime_c50`
(14,99 €) and `parkshield_lifetime_c75` (6,99 €) Active, Germany only. RevenueCat: products for both on the
entitlement `parkshield_pro`, in no offering. So the owner checklist of the plan is already done; what is left is
enabling a tier in Ops.

**Deploy order:** (1) deploy the API with the migration to the test server; (2) switch `promo.store_enabled` on there
and enter Apple sandbox codes in Ops; (3) run `docs/test-guide.md` §12b with an Android license tester and TestFlight;
(4) deploy to production with the switch **off** (migration applied, tiers seeded); (5) build the 1.3.0 apps with the
`production` profile (version 1.3.0 because of `expo-clipboard`: a native change, so nothing of the coupon UI reaches
1.2.0 installs, EAS Update cannot deliver it); (6) submit with the review notes and a limit-5 test coupon
(`docs/store-listing.md`), wait for review, release; (7) switch the feature on in production; (8) one real iOS purchase
with a tier code, refunded afterwards (design §14 open check).

**Final review fix wave (2026-12-09, `.superpowers/sdd/2026-12-09-store-coupons/fix-wave-report.md`):** the coupon
check reads the Apple code on its own transaction (`lock_timeout` 5 s, busy → 503 `promo_busy`) and the API pool waits
at most 15 s for a connection (C1); the campaign page forwards the visitor's `X-Forwarded-For` and shows „Gerade ist
hier viel los.“ on a 429, never „gibt es nicht“ (C2); `/app/gutschein/<CODE>` is a real fallback page (I1); iOS waits
neutrally after Apple's sheet („Kauf prüfen“, a sync when the app comes back) (I2); an Apple offer code that is no
tier name is matched by the code hash, an unknown one is stored `unattributed` (I3); a RENEWAL with an offer code (a
lapsed customer's coupon purchase) is matched to a reservation, and redemptions are unique per store transaction —
**new migration `20261218000100_promo_redemptions_per_transaction`** (I4, Ruling 4); a purchase keeps its reservation,
an Android cancel releases it (I5). Minors fixed: clock skew 2 min, limit 0 = exhausted, ops reads audited as reads
(list too), unattributed count of both platforms, `promo.apple_code_days` / `promo.apple_rotate_days` settings, ASC
timeout 20 s and no Apple `detail` in errors, Android Lifetime comparison with Play's price, click label „ungefähr“,
**migration `20261218000200_promo_reservations_retention`** (reservations deleted after 90 days), test-guide note on
the fake code after a used sandbox code. Parked minors with reasons: in the report. Deploy order unchanged (all three
migrations go together).

**Open items:** App Review answer for 3.1.1; the iOS Lifetime offer code and the iOS renewal were never verified end
to end (§75c); one sandbox resubscribe of a lapsed Apple subscriber with an offer code, to confirm it arrives as
`RENEWAL` (I4); lawyer questions `LEGAL_REVIEW.md` §19; parked review minors (product-mismatch purchases not
visible in ops, welcome letter without renewal line, ASC batch edge cases, dates not re-checked at match);
local E2E note: with a real `STRIPE_SECRET_KEY` but no `STRIPE_PRICE_YEARLY` in `.env`, the sprint2 / sprint10
checkout tests fail with 500 — that is the environment, not the code (AGENTS.md „Local E2E with real keys“).

**Final review and fix wave (2026-12-09):** one whole-branch review (2 Critical, 5 Important, 15 Minor), one fix
wave (`c8096a2`, `ea19d51`, `dbee2d8`, `6dbb1c0`, `b976900`), one scoped re-review: all Critical and Important fixed,
no new Critical/Important. Open before switching `promo.store_enabled` on for real users: (1) sandbox check that a
lapsed Apple subscriber who redeems a coupon arrives as RevenueCat `RENEWAL` (I4 is built on that); (2) parked
Minors: no app text for `promo_busy` (503 shows the generic error), `refund()` marks the newest redemption by match
time (a lapsed customer's refund processed before the RENEWAL match can flag the older row), test-server
redemptions from before the fix wave use `sub:<id>` keys (clean them before testing replays), plus review Minors 1,
7 (part), 8, 11 (part), 12, 13. Nothing deployed to production; the test server still runs the PoC state until the
next deploy.

**Test server (2026-12-09, owner: „انشر“):** deployed `d1696c2` (migrations `20261218000000`, `…0100`, `…0200`
applied), `promo.store_enabled` = true there (SQL with an audit row `settings.update`, reason „Owner request
2026-12-09“), api + worker restarted. Smoke test: endpoints mapped, `GET /v1/promo/public/NOPE` 404, check without
session 401, test coupon **`PSTEST25`** (25 %, year + lifetime, limit 5, campaign „agent smoke test“, audited
`promo.create`) → public lookup 200, `/g/PSTEST25` renders („25 % Rabatt auf ParkShield“, `noindex`), clicks counted.
The test server has no `ASC_*`: the sweep uses the fake adapter, so iOS tests need Apple **sandbox** codes entered
per tier in Ops („Sandbox-Code eintragen“, test environments only). Device tests need the 1.3.0 test builds
(`play-internal`, `testflight`). Production: not deployed, switch stays off.

**Test builds 1.3.0 (2026-12-10)** for the coupon device tests, both against the test server, channel `preview`:
Android `play-internal` versionCode **16** (EAS `6951718c`, AAB to be uploaded by hand: Play Console → Testing →
Internal testing → Create new release) and iOS `testflight` build **13** (EAS `3713b312`; `eas submit` queued in
Expo's free-tier queue as submission `ff94f8e4`). Nothing of 1.3.0 reaches 1.2.0 installs (new runtime).

### 76b. Store coupons on a real Android device: Annual with `PSTEST25` passes end to end (2026-12-10)

Run by the agent on the owner's Galaxy S25 over USB (`adb`). Play internal testing release **1.3.0 (16)** (AAB uploaded
by the owner) installed from Play over 1.2.0; new test account `PS-2026-000097` on `test.park-shield.de` (Gmail
+alias, the owner verified the mobile number himself). The Play Store must run on the Google account that is the
license tester (`and222row@…`); the phone also has two other Google accounts, and with another one selected Play
shows no subscriptions at all.

| Check | Result |
| --- | --- |
| Paywall without coupon | €19.99 / Jahr, €29.99 einmalig; „Gutscheincode?“ link under the plan card |
| Enter `pstest25` (lower case) → „Prüfen“ | „PSTEST25 · 25 % Rabatt“, „€14.99 im ersten Jahr, danach 19,99 € / Jahr“, „€21.99 statt €29.99“, buy buttons €14.99 / Jahr and €21.99 einmalig; two reservations (year + lifetime, android, 30 min) |
| Buy Annual | first attempt refused by Play („already subscribed“: the PoC's `parkshield_yearly` test subscription of 2026-12-09 was still renewing every 30 min on the same Google account); cancelled in Play → `CANCELLATION`, `EXPIRATION` at the period end; second attempt: Play sheet €14.99 first period, then €19.99, test card |
| Server | `INITIAL_PURCHASE` → subscription `play_store` / `year` / `active`; `promo_redemptions`: year, android, tier 25, 1499 EUR, proceeds 1071 (net of 19 % VAT and 15 % store fee), match **`reservation`**; year reservation `purchased`, lifetime reservation left `reserved` until it expires; PSTEST25 used 1 / 5 |
| App | „Willkommen bei ParkShield! Ihr Abo läuft.“ |

Findings (1 and 2 fixed the same day, see below):

1. **„NUR 2 € MEHR – DAFÜR FÜR IMMER“** with a 25 % coupon: the Lifetime button compares 21,99 € with the renewal
   price 19,99 €, while the button above says 14,99 € / Jahr (the real difference is 7 €). Misleading next to the
   coupon price; the claim should compare with the first-year price or be hidden while a coupon is applied.
2. **Mixed price formats** on the coupon lines: „€14.99“ / „€21.99“ (store-formatted, English locale) next to
   „19,99 € / Jahr“ (German).
3. **Store sync with two store contracts** (pre-existing, not coupon code): the PoC account `PS-2026-000085` owns
   `parkshield_lifetime_c25` and had `parkshield_yearly`. Every 30-min `RENEWAL` of the yearly subscription updated
   the lifetime row (the RevenueCat subscriber's best entitlement), so the yearly row stayed `expired` since
   2026-12-09 20:48 UTC while Play kept charging it. Entitlement is right (lifetime), but a customer who owns
   both would keep paying for the yearly one without any row in our data showing it.
4. While the year is still renewing in Play for the same Google account, the app shows „Sie haben dieses Abo bei
   Google Play schon gekauft. Tippen Sie auf „Käufe wiederherstellen““ to a different ParkShield account; restoring
   there would transfer the purchase (RevenueCat TRANSFER) away from the PoC account. Expected store behaviour, noted
   for support.

Not tested on Android this time: Lifetime with a coupon (this Google account already owns
`parkshield_lifetime_c25`; tier 50 needs a tier-50 store coupon, none exists yet), the ops view of the redemption
(staff passkey), the kill switch and the campaign page. iOS 1.3.0 (13) is on TestFlight.

**Fix of findings 1 and 2 (2026-12-10, app only, JavaScript):** `lifetimeFacts` (`components/lifetime-offer.tsx`)
takes the first-year price on the yearly button (`firstYearCents`, the coupon's year price when a year offer is
applied): „Nur … mehr“ is now Lifetime minus that price (21,99 € − 14,99 € = „Nur 7 € mehr“), and „Ab dem … Jahr
günstiger“ counts the discounted first year plus renewals. `couponPriceLines` writes the renewal at the normal price
with the store's own string (`full.year`, „€19.99“), so it matches the store-formatted coupon price next to it; any
other renewal amount stays in our format. Tests: `components/lifetime-offer.test.tsx`. Reaches 1.3.0 test builds as
EAS Update on `preview`.

**Apple sandbox codes for the iOS coupon tests (2026-12-10):** App Store Connect now has 10 sandbox codes per offer
for tiers 25 and 50 (Coupon 50 Annual and Coupon 50 Lifetime created today, expiring 2026-12-31). The CSV downloads
are in the owner's Downloads folder (never in git). The file name tells the type: subscription offers download as
`OfferCodeOneTimeUseCodes_<number>.csv` (Annual 25: `…694933`, Annual 50: `…695689`), in-app purchase offers as
`OfferCodeOneTimeUseCodes_<uuid>.csv` (Lifetime 25: `…fb26e8a8-…`, Lifetime 50: `…cfe38e96-…`). One Annual 25 and
none of the others were redeemed so far. Enter one code per tier in ops → Gutscheine → Tiers → „Sandbox-Code
eintragen“ before each iOS test.

**iOS device test with `PSTEST50` (2026-12-10, owner's iPhone, TestFlight 1.3.0 (13)):** new account
`PS-2026-000102`, Annual 50 sandbox code entered in ops (the ops page hides the sandbox form on the test server: its
`ops` container runs `NODE_ENV=production` without `APP_ENV=ci`, while the API allows it; the code was sent to
`POST /ops/v1/promo-tiers/year/50/manual-code` from the signed-in ops page, audited `promo.apple_code_manual`).
Coupon check, prices and both reservations fine; Apple's sheet accepted the code (a second try said „already used“),
yet RevenueCat never got a purchase: the app does not hand the store's transactions to RevenueCat after Apple's
sheet (the PoC called `Purchases.syncPurchases()`, the full build dropped it), and „Kauf prüfen“ only asked our
server. „Käufe wiederherstellen“ then sent only a `TRANSFER` of the Apple Account's old Lifetime from
`PS-2026-000092` to `PS-2026-000102`: the Apple Account is yesterday's and still has the yearly subscription bought
with the 25 % code, so the Annual 50 code (new and expired subscribers) created no new purchase. Not a valid test
account; nothing was redeemed on PSTEST50.

Fix the same day: `syncAppleRedemption` (`lib/coupons.ts`) calls `Purchases.syncPurchases()` (no password
prompt, unlike restore) before every „Kauf prüfen“ / app-to-front check; tests in `coupons.test.ts` and
`coupon-checkout.test.tsx`. Also seen: with a non-German storefront the iOS coupon lines mix euro (our prices) with
the store's dollars; „Kauf prüfen“ gives no visible feedback when the answer stays the same. iOS retest needs an
Apple Account that never bought ParkShield.

**iOS retest (2026-12-10, 02:47 local):** new account `PS-2026-000103`, second Annual 50 sandbox code. TestFlight
ignores the device's sandbox account: Apple's sheet bought with the App Store Apple Account (the same one as before),
„Offer Redeemed, 1 year for 9,99 €, then 19,99 €“. That Apple Account still has the yearly subscription from
2026-12-09 (RevenueCat: expires 2026-12-10 20:39 UTC), so Apple created no new transaction (the offer applies to
the existing subscription), and PSTEST50 shows no redemption. **The sync fix is verified:** after the EAS Update was
applied, „Kauf prüfen“ made the SDK post the device's transactions and RevenueCat answered with a `TRANSFER` of the
Apple Account's purchases to `PS-2026-000103` (lifetime row active there) without „Käufe wiederherstellen“. A
valid iOS coupon test needs an Apple Account without an active ParkShield subscription: another person's iPhone,
or this Apple Account after 2026-12-10 20:39 UTC, when it counts as an expired subscriber (that run also checks
the open item I4, a lapsed subscriber's coupon purchase arriving as `RENEWAL`).

**iOS coupon purchase passes end to end (2026-12-10, 03:34 local):** second iPhone, App Store account
`fplcopilot.review@…` (new internal TestFlight tester, App Store Connect role Marketing, ParkShield only), TestFlight
1.3.0 (13) with the `preview` EAS Update applied, new account `PS-2026-000104`, `PSTEST50`, third Annual 50 sandbox
code. Apple's sheet: „9,99 € for 1 year, starting today, then 19,99 € per year“, „Offer Redeemed“. The first
„Kauf prüfen“ on the fresh install (build's own code, update not yet applied) found nothing; after closing and
reopening the app twice the SDK sent the transaction: `INITIAL_PURCHASE`, `APP_STORE`, `SANDBOX`,
`parkshield_yearly`, `offerCode: "Coupon 50 Annual"`, 9,99 EUR → subscription `app_store` / `year` / `active`
(store price 999), `promo_redemptions`: PSTEST50, year, ios, tier 50, 999 EUR, proceeds 714, match **`reservation`**;
year reservation `purchased`. So both platforms now pass; still open on iOS: Lifetime with a coupon, the renewal at
19,99 € and a lapsed subscriber (I4).

**iOS Lifetime 50 passes too (2026-12-10, 03:41 local):** same second iPhone and Apple Account, new account
`PS-2026-000105`, Lifetime 50 sandbox code in ops (a first, wrong value sent by the agent was deactivated in the
database right away, `active = false`, before any account got it). „Kauf prüfen“: `TRANSFER` (the Apple Account's
Annual 50 from `PS-2026-000104` to `PS-2026-000105`) and `NON_RENEWING_PURCHASE`, `parkshield_lifetime`,
`offerCode: "Coupon 50 Lifetime"`, 14,99 EUR → `PS-2026-000105` lifetime active (store price 1499);
`promo_redemptions`: PSTEST50, lifetime, ios, tier 50, 1499 EUR, proceeds 1071, match `reservation`; PSTEST50 now
2 / 5. `PS-2026-000104`'s yearly row went `expired` with the transfer while the Apple subscription keeps renewing
under `PS-2026-000105`, next to its lifetime row: the same two-contracts case as finding 3 above.
Seen on the same run (pre-existing, not coupon code): after a Lifetime purchase the success screen
(`app/erfolg.tsx`, `paySuccessText`) still says „Ihr Abo läuft“, though Lifetime is no subscription; the contract
confirmation e-mail arrived at once. Fixed the same day: `erfolg.tsx` reads `/v1/billing/subscription` after a
payment and shows `paySuccessLifetimeText` („Ihr Schutz gilt dauerhaft – einmal bezahlt, kein Abo.“) for
`interval = 'lifetime'`; EAS Update on `preview`.

**Two store contracts fixed (2026-12-10, finding 3):** root cause in `parseSubscriber`
(`providers/revenuecat.ts`): it read only the product behind the `parkshield_pro` entitlement. With a lifetime and a
yearly subscription on one store account RevenueCat names the lifetime there, so the yearly subscription under
`subscriptions` was never read: the first sync after the lifetime ended the yearly row as a „re-purchase“, and every
later `RENEWAL` synced the lifetime row again. Now `parseSubscriber` also reports the store account's other
subscriptions as `StoreSubscriber.extra`, and `StoreSyncService.sync` keeps each of them in `syncExtra`: never live
(one live contract stays the rule), status `incomplete` while the store keeps it running (period, price and
transaction updated on every sync), `expired` once the store ends it, inserted as `incomplete` when it is new
(taking it over from another of our accounts like the main contract, `takeOver`), and logged as
„double subscription: a second store contract is still running next to the live one“ for ops (user id, store and
product only). In the app such a double purchase is blocked (`already_subscribed`); it comes from a transfer /
restore between two of our accounts with one Apple ID or Google account, or a code redeemed in the App Store
itself. Tests: `store.test.ts` („two contracts“, „extra contract“). Not yet: an ops hint or customer message for
such rows; existing rows on the test server are corrected by the next sync of the account.

**Automatic re-check after Apple's sheet (2026-12-10, owner request):** back in the app, the paywall checks for
the coupon purchase by itself at once, after 3 s and after 6 s (`IOS_RECHECK_MS` in `components/subscription.tsx`;
each check syncs the device's transactions to RevenueCat first) and shows „Wir finden noch keinen Kauf“ only after
the last one; a newer return to the app replaces an older series. „Kauf prüfen“ stays as the manual fallback.
Tests in `coupon-checkout.test.tsx`; EAS Update on `preview`.

**Test server runs `3a7cb6b` (2026-12-10, 04:45 local)**: the two-contracts fix, the automatic iOS re-check (app part
as EAS Update), the 16 ops setting labels and the CI fixes (app-config test, Semgrep); CI green incl. E2E. Checked
with a `store.sync` outbox event per account: `PS-2026-000105` now has its lifetime `active` and the Annual 50 bought
there as `incomplete` (period end 2026-12-11, 999), taken over from `PS-2026-000104` (log „store purchase
transferred“ and „double subscription …“); `PS-2026-000085`'s yearly row now carries its real end (the Play
subscription cancelled on 2026-12-10 00:18 UTC) and stays `expired`.

**Production runs `v1.0.14` (= `3a7cb6b`, 2026-12-10, 07:50 local), store coupons switched off.** Release step 4
of §76a. Contabo snapshot `before-v1-0-14` of the production VPS taken in the panel while the images were building,
before the migrations ran. `deploy.sh root@<production> v1.0.14`: migrations `20261218000000`–`…0200` applied, all
containers up, `/v1/ready` 200, home page and `/.well-known/apple-app-site-association` 200, `/g/<unknown>` shows
„Diesen Gutschein gibt es nicht.“, no error in the logs. `promo.store_enabled` is not set (default off): no coupon
check, no reservation, no Apple code sweep; 6 tiers seeded, 0 store coupons. Next (§76a steps 5–8): production app
builds 1.3.0 (`production` profile), store review with the review notes and a limit-5 test coupon, release, then
switch on in production and one real iOS purchase with a tier code, refunded afterwards.

**Store builds 1.3.0 (2026-12-10, from `c5d603a`, profile `production`, server `park-shield.de`, channel
`production`):** iOS **1.3.0 (14)** (EAS `c01b70e7`), submitted to App Store Connect with `eas submit --profile
testflight` (submission `44cf1599`, may wait in Expo's free-tier queue); Android **1.3.0 (17)** (EAS `22935fb9`,
AAB, to be uploaded by hand in the Play Console). Both contain tonight's app fixes (Lifetime claim, one price
format, Apple redemption sync, automatic re-check, Lifetime success text). Next: App Store Connect version 1.3.0
(„What's New“, review notes and the test coupon, `docs/store-listing.md`), Play production release, review.

**App Store Connect version 1.3.0 prepared (2026-12-10):** version created („Prepare for Submission“), build
**14** attached (not 13, which is the test-server build), manual release, German „What's New“: „• Gutscheincode:
Haben Sie einen Gutschein von einem unserer Partner, lösen Sie ihn auf der Tarifseite unter „Gutscheincode?“ ein.
• Klarere Preisangaben für Lifetime und mit Gutschein. • Kleine Verbesserungen und Fehlerbehebungen.“ The App Review
notes of 1.1.0 were carried over unchanged; the 1.3.0 coupon paragraph (`docs/store-listing.md`) and the review
coupon are added once the owner decides whether `promo.store_enabled` is on in production during the review. Not
submitted yet.

**Owner decision 2026-12-10: coupons stay off in production during the 1.3.0 review.** The App Review notes got
item 7 (`docs/store-listing.md`, „Used for 1.3.0“): the feature is disclosed as new and not active yet, redeemed in
Apple's offer-code sheet, and we offer to switch it on with a test coupon if the reviewer asks. Saved in App Store
Connect; „Add for Review“ is available, not submitted yet.

**iOS 1.3.0 (14) submitted for App Review (2026-12-10, 11:14 local)**: „1 Item Submitted“, status „Waiting for
Review“, manual release. Coupons stay off in production. After approval: Release (owner), tag `app-v1.3.0` on the
build's commit `c5d603a`, raise `version` to `1.4.0` on `main` (§49); then switch `promo.store_enabled` on in
production and run one real iOS purchase with a tier code, refunded afterwards (§76a step 8). Android 1.3.0 (17):
AAB waits for the owner's upload to the Play production track.

**Android 1.3.0 (17) submitted for Google Play review (2026-12-10)**: the owner uploaded the AAB (EAS `22935fb9`) to
the production track and sent it for review (managed publishing: after approval it waits for „Publish“).

**Android 1.3.0 (17) published on Google Play (2026-12-10)**: Google approved it; „Publish 1 change“ (production
17 (1.3.0), full rollout) pressed in the Play Console (developer account „Diyar Hussein“, reached through the
`fplcopilot.review` Google account). Tag **`app-v1.3.0`** = `c5d603a` (the commit of both store builds). iOS 1.3.0
(14) is still „In Review“ at Apple. `version` on `main` stays 1.3.0 until the iOS release (§49), then 1.4.0.
Coupons stay off in production until both stores have 1.3.0.

**iOS 1.3.0 approved but stuck (2026-12-10, evening):** Apple's e-mail „Review of your ParkShield (iOS) submission is
complete“ (21:50 local) and App Review → Submissions „Review Completed“, yet the version page still showed „In
Review“, so no „Release This Version“ button. On the owner's request we wrote to Apple Developer Support (App Review →
App Review Status → e-mail): **case ID 103039726230**, asking to set 1.3.0 to „Pending Developer Release“. Next:
release as soon as the button appears, then raise `version` to 1.4.0 on `main`.

**iOS 1.3.0 (14) released in the App Store (2026-12-10, late evening)**: the version page switched to „Pending
Developer Release“ some time after Apple's approval mail; „Release This Version“ pressed (Germany), status now „1.3.0
Ready for Distribution“. Both stores now sell 1.3.0 (tag `app-v1.3.0` = `c5d603a`). `version` on `main` raised to
**1.4.0** (§49): nothing published from `main` reaches 1.3.0 store installs any more. Apple support case
103039726230 is no longer needed. Coupons are still off in production; next: switch them on (runbook
`docs/runbooks/store-coupons.md` §2) and one real iOS purchase with a tier code, refunded afterwards.

**Store coupons switched on in production (2026-12-10/11, owner's request)**: ops → Einstellungen → Kill switches →
„Store-Gutscheine: Codes prüfen und reservieren“ → an (reason „1.3.0 live in App Store und Google Play;
Store-Gutscheine starten“, audited under the owner's staff account). The worker's `promo.apple_codes` job created the
four real App Store Connect custom codes within minutes (log „promo apple code created“ for lifetime 25, lifetime
50, year 25 and year 50; 1,000 redemptions each). No store coupon exists yet. Next: the first real coupon (runbook
§3) and one real iOS purchase with a tier code, refunded afterwards (§76a step 8).

## 77. App Store Small Business Program (2026-12-12)

Apple accepted the developer account into the App Store Small Business Program: the commission on our in-app
purchases (yearly 19,99 €, Lifetime 29,99 €) is 15 % instead of 30 % (≈ 14,28 € / 21,42 € per sale reach us).
Figures, Apple's conditions (USD 1 million per calendar year, app transfers) and Google Play / Stripe for
comparison: `docs/05-business.md` §2 „Store commission“. No code change. Open: check in the Play Console that
the account group is enrolled in the 15 % service-fee tier (it matters for the Lifetime one-time product).

## 78. Two videos on the website page `/app` (2026-12-12)

Owner request: the „Get the app“ page shows the product hero video and the „So geht's“ video. Layout
„side by side“ chosen by the owner (design `docs/superpowers/specs/2026-12-12-app-page-videos-design.md`,
plan `docs/superpowers/plans/2026-12-12-app-page-videos.md`).

- **Page:** the first card is two columns on desktop: intro, list and store badges left, the hero video in
  a phone-like frame right (on phones after the badges). Below it the card „So geht’s – in 35 Sekunden“,
  then the unchanged „Ohne Anmeldung möglich“ card. Component `apps/web/components/app-videos.tsx`
  (`HeroVideo`, `HowToVideo`), texts `appPage.heroVideoLabel` … `appPage.howToPlay` (DE + EN), icons
  `volume` / `volumeOff`.
- **Behaviour:** the hero starts by itself only muted and never with reduced motion; buttons „Video
  anhalten / abspielen“ and „Ton einschalten / ausschalten“ (WCAG 2.2.2). A refused autoplay leaves a
  working play button. „So geht's“ is a poster until tapped (`preload="none"`, nothing downloaded before),
  then plays with the browser's controls and sound.
- **Files:** `apps/web/public/videos/parkshield-hero.mp4` (2.7 MB) and `so-gehts.mp4` (1.7 MB) plus WebP
  posters, served by our own web app (no third-party player, CSP unchanged). Sources:
  `Downloads\park-ads\videos up to 20s\parkshield-product-hero-9x16.mp4` and
  `Downloads\park-ads\Posts\so gehts\sogehts-video-9x16.mp4`. Encoded with ffmpeg (the binary of the
  Python package `imageio_ffmpeg` works on the owner's PC):
  `-vf scale=720:1280 -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 128k`;
  posters `-ss 1` (hero) / `-ss 0.5` (So geht's) `-frames:v 1 -c:v libwebp -quality 80`.
- **Known gap (owner decision):** the „So geht's“ video is the render of 2026-12-08: step 4 shows
  „19,99 € im Jahr – alles inklusive“ without „oder einmalig 29,99 € (Lifetime)“. The owner chose to use it
  as it is for now; a new render only replaces `so-gehts.mp4` and `so-gehts.webp` (same encode).
- **Tests:** `e2e/tests/app-videos.spec.ts` (desktop): autoplay muted + pause + sound, reduced motion,
  refused autoplay, „So geht's“ loads nothing before a tap. Playwright's Chromium has no H.264/AAC, so the
  test records `play()`/`pause()` instead of really playing. axe on `/app` at 1280 px and 320 px: no finding
  from the videos, no horizontal scroll.
- **Found on the way (not fixed, pre-existing):** with `APP_STORE_URL` / `PLAY_STORE_URL` set, axe reports
  `label-content-name-mismatch` on the store badges (`aria-label` „Im App Store laden“ vs. visible
  „Laden im App Store“). CI runs without the URLs, so the a11y sweep does not see it; live on `park-shield.de` it applies.
- **Final review (fresh reviewer) fixed:** the „So geht's“ focus ring was clipped by the rounded wrapper
  (button and video now round and clip themselves); the hero kept a fixed width and lost its 9:16 shape —
  and its burned-in subtitles — on short screens (now sized by height, `h-[min(60vh,391px)]`). Both have
  an E2E (6 tests in `app-videos.spec.ts`).
- **Captions (2026-12-12):** the owner confirmed a voice-over in „So geht's“, so it has German captions
  `apps/web/public/videos/so-gehts.de.vtt` (`<track kind="captions" srclang="de" default>`, label
  `appPage.captionsLabel`). Text transcribed locally with `faster-whisper` (model `small`, downloaded with the
  owner's OK, cache `~/.cache/huggingface`), two recognition errors corrected („Ihr Auto“, „Handynummer“).
  A new render of the video needs a new VTT (same steps). E2E case „German captions“.
  **Live as `v1.0.16`** (= `e5c3fc5`, CI green, test server first): the VTT is served as `text/vtt`, the track loads
  8 cues on `park-shield.de`.
- **Deferred minors:** pause the hero when scrolled away and skip autoplay with Save-Data; the refused-autoplay
  E2E should reject only the first `play()`; `sizes="300px"` on the poster image and no second poster fetch
  after the tap; exclude `/videos/*` from the `proxy.ts` matcher.
- **CI note:** the app test `icons.test.tsx` requires every website icon in `apps/mobile/src/components/icons.tsx`
  too, so `volume` / `volumeOff` were added there (fix after CI run 49023723171 failed).
- **Test server** runs `e61a856` (2026-12-12, stale `deploy.lock` of the 2026-12-10 deploy removed first).
- **Live:** `park-shield.de` runs **`v1.0.15`** (= `9a9470c`, CI green) since 2026-12-12, no migrations, so no snapshot. Checked: `/app` 200 with the hero, videos 200 and range 206, the hero plays muted in Chrome, `/v1/ready` 200.

## 79. Paywall „Später“, subscribe reminders and our own alert sound (2026-12-15)

- **Design:** `docs/superpowers/specs/2026-12-15-paywall-later-and-alert-sound-design.md` (approved by the
  owner 2026-12-15); plan `docs/superpowers/plans/2026-12-15-paywall-later-and-alert-sound.md`.
- **Built 2026-12-15 (not released):** app `6aa78bb`…`907aecc` (`lib/subscribe-reminders.ts`,
  `lib/plan-state.ts`, `components/no-plan.tsx`, `app/tarif.tsx` „Später“, Start / Warnungen / Konto,
  channels `alerts_v2` + `reminders` in `lib/push.ts`, `assets/sounds/ps_alert.wav`,
  `assets/sample-decal.png` from `scripts/landing-decals.ts`); API `00aa25b` (`notifications/app-version.ts`,
  `AppPushMessage.sound`, `fcmBody`). App Jest 267, API notifications/providers/chat/app 125 + 8 new.
- **Android channels from 1.4.0:** `alerts_v2` „Warnungen“ (our sound, alerts), `alerts` renamed
  „Weitere Mitteilungen“ (default sound: „Bin gleich zurück“, welcome-print reminder; older builds still
  get alerts there), `reminders` „Erinnerungen“ (subscribe reminders).
- **Final review (fresh reviewer) fixed `5959d7a`:** sign-out now cancels the reminders already scheduled in
  the OS; a refusal of the system prompt after „Ja, erinnern“ no longer goes through `requestPermission()`
  (which reported push-denied and mailed the owner). Deferred minors: a cold start from a reminder tap may
  stack two paywalls; `router.replace('/')` after the question from a pushed `/tarif`; reminder 3 price from
  `PLAN_PRICE_CENTS`; switch in Konto's plan group (spec: Benachrichtigungen); user settings on `alerts` do
  not carry over to `alerts_v2` (release note); chat on an „Ich warte“ alert uses the default sound; header
  comment of `scripts/landing-decals.ts`; only the `alert` kind tested end-to-end for the sound.
- **Device test 2026-12-15 (Samsung S25, Android, EAS `preview` build 1.4.0 `467cd766` + EAS Update
  `5959d7a`, test server `5959d7a`, new account):** sign-up → paywall „Später“ → question → Start ✅; four
  reminders scheduled for +1/+3/+7/+14 days 18:00 (`dumpsys alarm`) ✅; Start „So funktioniert“ with the
  „MUSTER“ decal ✅; Warnungen lock card → „Jetzt schützen“ → paywall ✅; second „Später“ goes back without
  asking ✅; Konto switch off removes all, on restores the same dates ✅; cold restart within 24 h opens no
  paywall ✅; channels `alerts_v2` (`raw/ps_alert`, importance 5), `alerts` „Weitere Mitteilungen“,
  `reminders` (importance 3) ✅; after Gratiszugang + sign-in the reminders were gone and the no-plan screens
  hidden ✅; test alert („Licht brennt noch“) arrived by FCM on `alerts_v2` with `raw/ps_alert` ✅.
  **Not tested on a device:** the Google Play purchase (a sideloaded APK cannot buy: „not configured for
  billing“; needs a Play internal-testing build), a reminder notification firing and its tap, iOS.
- **UX notes from the device test, fixed on the owner's request (2026-12-15):** without a back arrow the
  paywall has a ✕ in the header that works like „Später“ (`paywall-close`); „Schritt 5 von 5“ shows only in
  the sign-up (`/app-sperre` opens `/tarif?flow=signup`), no longer on a paywall opened from Start or
  „Jetzt schützen“. Checked on the phone with a new account the same day: sign-up paywall ✕ + step bar ✅,
  ✕ asks the reminder question ✅, paywall from Start without the step bar ✅ — but there the ✕ showed next
  to the back arrow: the global `router.canGoBack()` still answers from the previous state while a pushed
  screen renders the first time. Fixed with the screen's own `useNavigation().canGoBack()` (test „no ✕ on a
  pushed paywall even while the global router still says it cannot go back“). Not enough on the phone:
  options set by `<Stack.Screen>` stay set when the element goes away, so a ✕ shown for one render stayed.
  `/tarif` now always renders `<Stack.Screen>` and sets `headerRight: undefined` when it can go back (test
  „a ✕ shown for a moment goes away again once the screen can go back“; the test mock now keeps options
  like expo-router does). Still not enough on the phone: the first render of the pushed paywall sees the
  old navigation state and nothing renders the screen again. `/tarif` now asks
  `navigation.canGoBack()` after mount and on every `focus` event (state, default „can go back“, so no ✕
  flashes on a pushed paywall); test „a pushed paywall checks its way back again when it gets focus,
  without another render“.
- **Part A (JavaScript):** „Später“ on `/tarif` (today a dead end: opened with `router.replace` in the
  sign-up), a browsing mode with sample alert and a „MUSTER“ decal (static image, no real code), the
  paywall again at most once per 24 h, and **one** opt-in series of local subscribe reminders after 1, 3,
  7 and 14 days (owner decision: limited, not daily). Only for accounts that never had a contract.
- **Part B (native):** our own alert sound, the ElevenLabs SFX generation `LY3EIaN9cNrAYN6rMDmf` (flow
  „ParkShield alert sound“, marimba, chosen by the owner); converted to WAV, Android channel `alerts_v2`,
  `fcmBody` picks the sound by push kind and `app_version >= 1.4.0`. Owner to confirm the ElevenLabs
  plan allows commercial use.
- **Shipping (owner decision):** both parts with the 1.4.0 store release, no EAS hotfix for 1.3.0.
- **Checked on the way:** without a plan no vehicle and no code can be created (`entitlements.require`),
  and a printed decal shows „inactive“ without an active contract (`scannerDecision`), so browsing
  without a plan cannot give a working decal.

**Store builds 1.4.0 (2026-12-15, from `544cddc`, profile `production`, server `park-shield.de`, channel
`production`):** iOS **1.4.0 (15)** (EAS `2e061d73`), uploaded to App Store Connect with `eas submit --profile
testflight` (submission `f7ac9696`); Android **1.4.0 (18)** (EAS `be5281b1`, AAB, to be uploaded by hand in the
Play Console). **Before submitting for review (§49 step 17):** deploy the server part to production first (tag
`v1.0.17` = `main`; since `v1.0.16` only `00aa25b`, the alert sound for app ≥ 1.4.0, no migration; without it 1.4.0
works but plays the default sound). Also open: the owner confirms the ElevenLabs commercial licence of the sound,
the lawyer question `LEGAL_REVIEW.md` §20 (reminder consent), a Play internal-testing purchase and an iOS test
(TestFlight 15 against production). Draft „What's New“ (German): „• Erst umsehen, dann entscheiden: Sie können die
App jetzt auch ohne Tarif kennenlernen. • Auf Wunsch erinnern wir Sie höchstens viermal an den Abschluss. • Eigener
Warnton: ParkShield-Warnungen erkennen Sie jetzt am Klang. • Kleine Verbesserungen und Fehlerbehebungen.“

**`park-shield.de` runs `v1.0.17` (= `1973711`, 2026-12-15):** the alert sound for app ≥ 1.4.0 (`00aa25b`) plus a
CI fix: Semgrep (`regex_dos`) had blocked CI since `00aa25b` because `appVersionAtLeast` checked the
device-supplied `app_version` with a regex; it now splits on dots, checks each part for digits and caps the
length at 32 (tests in `app-version.test.ts`). CI fully green on `1973711`, test server deployed first, then the
tag; production `/v1/ready` true, home page, `/app` and the Apple app-site file 200, all services up, no errors in
the logs. No migration. Store builds 1.4.0 (iOS 15, Android 18) were made from `544cddc`: the app is the same,
so they need no rebuild. Still open before review: ElevenLabs licence, `LEGAL_REVIEW.md` §20, Play internal
purchase test, iOS TestFlight test.

**iOS 1.4.0 (15) submitted for App Review (2026-12-15, 20:29 local, owner instruction „ارسل للمراجعه“):** version
1.4.0 created in App Store Connect, build **15** attached, German „What's New“: „• Erst umsehen, dann entscheiden:
Sie können die App jetzt auch ohne Tarif kennenlernen. • Auf Wunsch erinnern wir Sie höchstens viermal an den
Abschluss – jederzeit unter Konto abschaltbar. • Eigener Warnton: ParkShield-Warnungen erkennen Sie jetzt am Klang.
• Kleine Verbesserungen und Fehlerbehebungen.“ The review notes of 1.3.0 were kept and got one paragraph on 1.4.0
(paywall can be closed, no vehicle or code without a plan, the opt-in local reminders: asked once, at most four in
14 days, nothing from our server, switch under Konto; own alert sound). Manual release. Status „Waiting for
Review“. **Android 1.4.0 (18):** the AAB (75 MB, EAS `be5281b1`) is too large for the browser upload tool, so the
owner uploads it in the Play Console (production, Germany) with the same release notes, as for 1.3.0.

**Android 1.4.0 (18) published on Google Play (2026-12-16, owner):** accepted by Google and published by the owner
(managed publishing, production, Germany). Tag **`app-v1.4.0`** = `544cddc` (the commit both 1.4.0 store builds were
made from). **iOS 1.4.0 (15)** was still „In Review“ in App Store Connect on 2026-12-16 (no Release button yet);
once Apple approves: press Release (manual release), then raise `version` to **1.5.0** on `main` (§49 step 20;
held back until then, because `main` must not change `version` while a version waits for review).

**iOS 1.4.0 (15) released in the App Store (2026-12-16):** Apple approved it („Pending Developer Release“) and,
on the owner's instruction, „Release This Version“ was pressed in App Store Connect (Germany); status now „Ready for
Distribution“. Both stores now sell 1.4.0 (tag `app-v1.4.0`). `main` opened **1.5.0** (`version` in
`apps/mobile/app.config.ts`, so `runtimeVersion` 1.5.0): updates published from `main` no longer reach 1.4.0 store
installs; an urgent JavaScript fix for 1.4.0 starts from the tag (§49 section 6). Still open from §79: the ElevenLabs
commercial licence for the alert sound and `LEGAL_REVIEW.md` §20.

**Payment mail named a Lifetime purchase „Jahresabo“ (found in production 2026-12-16):** a real App Store Lifetime
purchase (29,99 €) reached payment@ as „Zahlung eingegangen: ParkShield-Jahresabo (neu)“. Cause: Stripe and store
lifetime purchases are queued with kind `subscription` like a yearly one, and `PaymentNotifyService` named the
product from the kind only. Fix: `productLabel(kind, interval)` in `billing/payment-notify.service.ts` reads the
contract's interval; lifetime is „ParkShield Lifetime (einmalig)“ in the payment mail and the later „Anhang
nachgereicht“ mail. Test `lifetime purchase: named Lifetime, never „Jahresabo“` in `payment-notify.test.ts`
(red without the fix, billing + mail 228/228 green). Only the internal payment mail was wrong; amount, contract,
customer mails, the contract PDF and the welcome letter already used the real interval. Mails already sent stay
as they are.

**`park-shield.de` runs `v1.0.18` (= `37be5e9`, 2026-12-16):** only this payment mail fix, no migration. CI green on
`37be5e9`, test server deployed first (ready, no errors), then the tag; production `/v1/ready` true, home page,
`/app` and the Apple app-site file 200, all services up, no errors in the logs.

**Correction (2026-12-16): that Lifetime purchase was an Apple sandbox purchase, not a real one.** It came from
TestFlight 1.4.0 (15), which talks to production; TestFlight always buys in the App Store sandbox (no money moved).
RevenueCat shows the customer (`PS-2026-000078`) with „This Customer has sandbox purchases“ and „Total Spent USD 0“.
**Open bug:** production treats store sandbox purchases as real: `StoreSubscriber.sandbox` (`providers/ports.ts`) is
parsed from RevenueCat's `is_sandbox` but never read, so `StoreSyncService` creates a live contract, sends the
contract confirmation and queues the payment@ mail. App Review also buys in the sandbox against production, so the
fix must keep the entitlement working; owner decision pending (recommended: keep the entitlement, mark the contract
as a sandbox/test purchase in ops, send no payment/contract/welcome mails). The test contract of `PS-2026-000078` is
still live in production.

## 80. App store ads: Apple Ads and Google Ads (2026-12-16)

**Apple Ads** (account on the App Store Connect team, created by the owner): campaign „DE – Suche – Allgemein“,
search results, Germany, 5 €/day, manual bids. Ad group „Allgemein“: Search Match on (0,30 €), 15 keywords at
0,60 € (falschparker, zugeparkt, auto zugeparkt, einfahrt zugeparkt, falschparker melden, parkplatz blockiert,
auto qr code, qr code auto, autobesitzer/fahrzeughalter kontaktieren, halter benachrichtigen, auto nachricht
hinterlassen, licht am auto an, abschleppen, parkshield), 9 campaign negatives as **broad** (car parking, easypark,
parken bezahlen, parkhaus, parking game, parkschein, parkster, parkticket, spiel). A promo credit shows as applied on
2026-12-16 under Billing; Apple shows no amount (the page advertises 100 USD for new accounts). Next: a custom
product page in App Store Connect for a stronger ad (needs Apple review).

**Google Ads** (account 673-601-8891 on the Play Console's Google account): app campaign „DE – Android –
Installationen“ for `de.parkshield.app`, Germany (presence only), German, install volume without target CPI,
5 €/day, 5 headlines + 5 descriptions (German, „Sie“), 6 images, 6 videos, audience signal „Autofahrer DE – Parken &
Falschparker“ (12 Google search terms, EasyPark and ADAC app users, Auto/Truck & SUV enthusiasts). **Still a draft:
payment details are the owner's step.** Sign-up offer: 400 € credit only after spending 400 € in the first 60 days
after billing setup (5 €/day reaches about 300 €).

**Assets:** `node scripts/ad-assets.mjs` renders the images (1200×628, 1200×1200, 1200×1500; messages „Zugeparkt?
Halter erreichen.“ and „Erreichbar. Nummer bleibt privat.“) into `apps/mobile/assets/store/ads/` (git-ignored, like
the Play screenshots it reads). Videos: the website's `parkshield-hero` and `so-gehts` in 16:9 and 1:1 (ffmpeg,
blurred background) plus the 9:16 originals, uploaded **unlisted** to the owner's personal YouTube channel (owner
decision): youtu.be/rtxifWZQlZQ (hero 16:9), shorts/K0AnqMJm8cw (hero 1:1), shorts/1V3fqAGo-pY (hero 9:16),
youtu.be/31Tbpymz_RU (so-gehts 16:9), shorts/UKmBFpmPdCk (so-gehts 1:1), shorts/CdilcJgcVuI (so-gehts 9:16); the
hero videos are marked „KI verwendet“. The Google Ads draft once dropped images and audience on a reload; check
the review page shows „6 images, 6 videos, 5 headlines, and 5 descriptions“ and the audience before publishing.

**Check 2026-12-24, 18:35 (read only, nothing changed):** the Android campaign shows 33 €/day and „Eligible“, no issue
in diagnostics, policy or billing, but it stopped serving at 05:00 after 9,86 € (no impressions since; on 2026-12-23
it stopped at 09:00 after 10,15 €), as if the old 10 € were still the limit. Cause unknown. Look at the hourly
segment again on 2026-12-25; if it stops near 10 € once more, ask Google support. iOS: 27,49 € that day, still serving.
Same evening (owner request): one-time rule „Android Budget 34 EUR 24.12. abends“ sets the Android budget to 34 €/day on
2026-12-24 between 19:00 and 20:00 CET, to make Google take the budget value again; the rule of 2026-12-27 (back to
10 €) is unchanged.
The rule ran at 19:50 (budget 34 €), but nothing was served up to 20:50. **Google Ads support chat (AI agent, 2026-12-24):**
the account has a temporary, automatic daily spending limit of about 10 € because it is new and pays by direct debit;
it overrides the campaign budget, is not shown in the account and cannot be raised by support staff. It rises by itself
with successful payments, or usually within about 5 working days after a credit card becomes the primary payment method
and the bank account is removed (owner's step). Until then a higher Android budget has no effect. Not confirmed by a person.
**2026-12-24, 21:42:** the owner made a card the primary payment method and the bank account is gone from the list, so the
limit should be lifted around 2027-01-04 (5 working days, holidays excluded). The budget is back at 10 € from 2026-12-27
(rule); raise it only after a day clearly above 10 € is possible again.
**Doubt about that answer:** the iOS account is as new and also pays by direct debit, yet spent about 31 € on 2026-12-24,
so „new + direct debit“ alone does not explain the Android limit. Its first automatic 50 € debit was pending that day.
**Second support answer (AI agent, about 21:47):** no daily spending limit is active now and the drop is normal bidding
fluctuation. That contradicts the first answer and does not explain 15 hours without impressions. Live chat with
a person was not available (the form can also ask for a call back, it needs a phone number), so an **e-mail request for a check by a person** was sent through the contact form the same evening
(reply by e-mail to the account's login address, „usually within one working day“, holidays may delay it). It asks whether
a limit exists or existed, why serving stopped at 05:00 and what to do. No case number was shown. At 21:49 the campaign
was still at 9,86 €.
**Resolved for now, 2026-12-24, about 22:10:** Google's e-mail reply (signed „powered by Google AI“) confirms a temporary
daily spending limit on the Android account (new, direct debit at first); the amount is confidential and it is adjusted
automatically over time. The same evening the first 50 € were charged to the new card, and the campaign serves again:
22,11 € and 35 clicks that day (9,86 € and 21 clicks at 21:49), so more than 10 €/day is possible. Cause and effect are
likely, not proven. Google also reports a known fault with 1–2 hour drops of Android app campaigns on AdMob/Display (fix
planned for early January) and advises against pausing or changing budgets because of it. Budget rule of 2026-12-27 unchanged.
**2026-12-25, 13:35 (iOS campaign not serving):** „DE – iOS – Installationen“ (673-601-8891) is „Eligible (Limited)“ with
policy „Under Re-Review – Not allowed in Germany“ on the whole ad (all 35 assets), found by Google's automated checks; no
rule is named. By hour the ads ran until about 09:00 (1,708 impressions, 9.82 €), then zero. Google's help page
(adspolicy/answer/1722120): an ad under re-review does not serve, the status is temporary and cannot be appealed; most
reviews take one business day, contact support after more than a week. Do not edit the ad (it restarts the review). The
Android campaign (205-243-7146) is „Eligible“. App Store downloads until 2026-12-23: 142 App Units in Trends, 64
first-time downloads in Analytics (difference unexplained).
**Support contacted the same day (owner request):** the AI agent confirmed the temporary re-review, usually 24 to 48 hours
(1 to 2 working days), and said support cannot speed it up; no live chat was offered, only a phone number and e-mail. An
**e-mail request for a check by a person** was sent through the contact form (trigger, affected asset or policy, end of
the review, changes needed). The answer goes to the login address of the iOS Ads account; no case number was read.
**Support's e-mail answer (2026-12-25, signed „powered by Google AI“):** a routine automated re-check, not caused by a change
of ours; no policy violation and no disapproval; usually 24 to 48 hours, then serving resumes by itself; no appeal possible
and nothing to do. **Leave the iOS campaign alone until it is approved: no change to texts, creatives, budget or bidding
(it restarts the review).** Checked right after: still „Eligible (Limited)“, 1,714 impressions and 9.82 € that day (not
serving). If it is still under review on 2026-12-28 (first working day), answer the e-mail.
**Reply sent the same day (owner request):** the campaign was timed for the Christmas holidays, so a person should finish the
review with priority; asked whether a person took the case, by when it ends and whom else to contact (support case
9-5235000041449, answer comes to the iOS Ads account's mailbox).
**Answer (2026-12-25, 14:15):** refused. Support cannot speed up or override a review, and there is no other team or escalation
path; normally 1 to 2 working days from 2026-12-25 09:00, then serving resumes by itself. Keep the campaign unchanged; check
again on 2026-12-28.

**2026-12-25, Display campaign for two days (owner request):** „DE - Display - Mobil - 2 Tage“ (campaign 24669874955) in
Ads account 205-243-7146, published and enabled: **20 €/day, 2026-12-25 to 2026-12-26** (Display campaigns take dates
only, no hours), Germany (presence), German, **mobile phones only** (no computers or tablets, all operating systems),
„Maximize clicks“, audiences Auto Enthusiasts and in-market Motor Vehicles, optimized targeting off. One responsive
display ad to `https://park-shield.de/app`: 13 of the app campaign's 20 images, 5 videos (limit; three „Zugeparkt“ 15 s, „YouTube Ad 15s“ 1:1, „Erreichbar“ 30 s 9:16), its 5
headlines and 5 new descriptions; Google's asset enhancements, auto-generated video and AI images are off. Ad strength
„Excellent“; the ad was „Pending – Under review“ right after publishing. The website has no Google tag (none was added:
privacy promise), so this campaign reports **clicks, not installs**. It ends by itself.
**Extended to 2026-12-27 (owner decision, same day)** because the ad was still „Under review“ with no impressions; the name
keeps „2 Tage“, budget and ad unchanged.
**Paused 2026-12-25 about 18:30 (owner request, he had already paused the ad at 17:47):** it served clicks worth 123.01 € on a
20 €/day budget within about two hours of the approval (152 clicks, 7,197 impressions, 0.81 € per click). The budget was never
changed; Google overdelivered. Billing already shows an „Overdelivery“ credit of 67.68 €, so about 40 € (twice the daily budget,
Google's cap per day) should remain; the reports still lag, check the credit again. Lesson: a day can cost up to twice the
daily budget, so set half of the wanted daily maximum, and set a maximum CPC with „Maximize clicks“.
Checked again at 18:52: billing shows the full 123.01 € and an „Overdelivery“ credit of 83.78 €, so about 39 € remain.
At 23:25: billing corrected to 119.77 € with a credit of 80.55 €, so still about 39 € net; paused, 148 clicks, no new spending.
The owner decided to keep the campaign paused, not to delete it.

**Android pacing, checked 2026-12-25 23:30 (nothing changed):** on 2026-12-25 20.60 € of 37.28 € went between 00:00 and 02:00 (9 of 16
installs) and almost nothing after 12:00. The app campaign settings offer no ad schedule and no delivery option, only budget and an optional
„target cost per install“ (not set; bidding is maximize installs). Cost per install: 1.31 € up to 2026-12-23 (55 installs, 72.25 €),
2.74 € on 2026-12-24/25 at 33–34 €/day (27 installs, 73.94 €). Proposed to the owner: target 2.00 €; Google advises a budget of 50 times
the target, so a low target can slow serving.
**Set the same night, about 23:40 (owner decision): target cost per install 1.50 €** (bid strategy now Target CPA; budget 34 €/day and the
rule of 2026-12-27 unchanged). It is an average, not a cap. Check on 2026-12-26 in the evening: impressions, spend by hour, cost per
install; if it hardly serves, raise the target to 2.00 €.

**Android ads stopped by a declined payment (seen 2026-12-26 about 03:30):** Google's 100 € threshold charge of 2026-12-25 was
declined („Insufficient funds“), and the account shows „Your ads aren't running – Make a payment towards your overdue account
balance“ (balance 98.26 €). The owner has to pay; nothing was changed. On 2026-12-26 until then: 5.94 €, 2 installs (2.97 € each),
almost all between 02:00 and 03:00, too little to judge the 1.50 € target. Start the check again once the ads run.
**Paid the same night, about 03:35 (owner approved, he did the identity check himself):** 101.78 € as a manual payment; the „ads aren't
running“ banner is gone and the campaign is „Eligible“, but no new spending was visible yet. 2026-12-26 so far: 5.94 €, 3 installs
(1.98 € each). Google raised the automatic charge threshold from 100 € to **200 €**: keep that much on the card, or the ads stop again.
**Checked 2026-12-26 13:20:** the ads run again (open balance 2.94 €). The owner raised the target cost per install from 1.50 € to **1.70 €**
in the Google Ads mobile app at 11:31. Today: 8.86 €, 7 installs, **1.27 € each** (2026-12-25: 2.33 €). By hour: 02–03 5.61 € / 4 installs,
11–12 1.61 € / 3, all other hours together 1.64 € / 0. Google shows „Limited by budget“ and suggests 68 €/day; not applied, because only
8.86 € of 34 € was spent by then. The rule still lowers the budget to 10 €/day on 2026-12-27.

**Checked 2026-12-27 02:16 (iOS):** „DE – iOS – Installationen“ (673-601-8891) is „Ended“. On 2026-12-26 at 12:41 the end
date was changed in the Google Ads mobile app from „No end date“ to 2026-12-26 23:59:59. The ad group is also still
„Under Re-Review“. Nothing was spent on 26 December; in total 70.07 €, 9,004 impressions and 8 measured installs
(8.76 € each; only people who agree on `/messung` count). It serves again only after the review ends **and** the end date
is moved or removed (budget still 33 €/day). Nothing was changed; the owner decides.

**Checked 2026-12-27 00:37 (Android):** 26 December closed at 72.69 €, 36 installs, 2.02 € per install. The owner
changed the campaign in the Google Ads mobile app: 15:21 target cost per install (1.70 €) removed, bidding is now
„Maximize conversions“ without a limit; 17:38 budget 34 € → 70 €. From 17:00 to 19:00 the campaign then spent 62.18 €
for 29 installs (2.14 € each), nothing after 19:00; before 17:00 it was 10.51 € for 7 (1.50 €). The rule ran at 00:13
on 27 December: budget 10 €/day. Today so far 2.20 €, no install. Open balance 66.72 €. In production only 1 person
signed up on 26 December (until 22:45, all platforms), so most installs do not reach the sign-up.

**App Store downloads on 2026-12-24 (read 2026-12-26):** 14 first-time downloads (12 app referrer, 2 App Store browse), the same 14 as
App Units in Trends; 2026-12-23: 6, 2026-12-22: 14. App Units since the release: 156. About 600 unique product page views from app
referrers that day, so roughly 2 % of the visitors installed. Google spent 33.03 € on the iOS campaign that day.

**Downloads until 2026-12-26 (read 2026-12-27): 285.** App Store 159 App Units (Trends, since the release; count only the
ParkShield row, the overview total also contains other apps), Google Play 126 device acquisitions (2026-11-29 to 12-26, may
include our test devices; about 98 devices still have the app). Apple's Analytics page showed fewer first-time downloads before.

**App Store sales until 2026-12-26 (Trends → Sales):** none for ParkShield after refunds: one yearly plan sold on 2026-12-01 and
refunded on 2026-12-02 (both UTC). The sales total on the Trends overview belongs to another app in the same Apple account.

**Google Play sales:** the two Lifetime purchases of 2026-12-23 and 2026-12-26 are from real customers (owner, 2026-12-27), so
Android has the first real store sales.

**Anonymous step counts, production, 2026-12-19 to 2026-12-27 (read 2026-12-27; Android / iOS):** first slide 56 / 25, third slide
25 / 23, sign-up opened 20 / 20, **code requested 4 / 10**, plan screen 8 / 7, buy tapped 2 / 1, bought 2 / 0. 14 new accounts
since 2026-12-22. Biggest loss: 26 of 40 leave at the e-mail field. The demo was opened 31 times but finished once. Google Ads
reported 63 Android installs for 24 to 26 December, the app counted 25 first opens there. `register_done` (23) is higher than the
codes requested and not reliable. Pay first (§87) moves the e-mail behind the purchase; it still waits for
`LEGAL_REVIEW.md` §24 Q1 to Q3. Small numbers, team devices included.

**2026-12-28, iOS campaign, still under re-review (owner request: appeal and follow up):** status „Eligible (Limited)“, ad
„Under Re-Review“, 70.05 € and 9,004 impressions in total, nothing served since 2026-12-25. Conversions now read 16
installs (4.38 € each; 8 on 2026-12-27, late reports). On 2026-12-27 at 21:06 the end date was moved in the Google Ads mobile app
from 2026-12-26 to **2026-12-28, 23:59:59**, so the campaign ends again tonight even if the ad is approved. The status popup
shows „Appeal“, but its form link only opens the support chat; support and the contact form both say an appeal is
unavailable while an ad is under re-review. Support: automated review, no person has looked at it, due 2026-12-28 to 29;
after that a manual review can be requested. A new **e-mail request for a check by a person** was sent through the
contact form (answer goes to the iOS Ads account's mailbox). Nothing in the campaign was changed.

**Support's answer (2026-12-28, 21:18, case 4-9506000041561, AI-generated):** the review cannot be sped up; „Under
Re-Review“ is a temporary re-check, not a disapproval; no appeal until there is a policy decision; no policy or asset is
named and no date is given beyond „24 to 48 hours“. New: do not edit the **campaign settings** either while the review
runs (it resets the queue). For a longer run the end date has to be extended; the mail does not say whether that edit
also resets the review, so the safe order is approval first, then the end date.

**Apple Ads, checked 2026-12-28:** „DE – Suche – Allgemein“ is **removed** („Entfernt“), so a restart needs a new
campaign. December figures: 11.61 €, 1,019 impressions, 26 taps (0.45 €), 9 installs (1.29 €). Installs by keyword:
parkshield 4, falschparker 2, falschparker melden, auto zugeparkt and auto qr code 1 each; the other keywords none. It
never came near its 5 €/day: search volume and bids (0.60 €) were the limit, not the budget. The owner asked for a
temporary App Store campaign while the Google iOS ad is under re-review; proposed, nothing created yet.

**Apple Ads, new campaign prepared, not created (2026-12-28):** the owner asked for a draft only. Apple Ads has no saved
drafts in this form, so the values live only in the open browser tab; if it is closed, enter them again: „DE – Suche –
Jahreswechsel“, search results, Germany, 2026-12-29 00:00 to 2027-01-04 00:00, 10 €/day, manual bids, ad group
„Allgemein“, Search Match on at 0.30 €, 16 broad keywords at 1.00 € (falschparker, falschparker melden, falschparker app,
falschparker anzeigen, zugeparkt, auto zugeparkt, einfahrt zugeparkt, parkplatz blockiert, parkplatz zugeparkt, auto qr
code, qr code auto, auto aufkleber, halter benachrichtigen, halter kontaktieren, fahrzeughalter kontaktieren,
abschleppen), parkshield at 0.60 €, and the same 9 broad negatives as before. Billing: a valid card is on file; the only
invoice (2026-12-23) charged 0.00 €, and a promo credit was applied on 2026-12-16 (remaining amount not shown).

**Apple Ads campaign created (seen 2026-12-29):** „DE – Suche – Jahreswechsel“ now exists as campaign 2145436000, created
from the prepared form, not by the agent. The page loaded right after creation said „Kampagnen-Startdatum nicht
erreicht“ and 0.00 € spent. Not checked since: the Apple Ads session on the PC has expired, so the live status, the
keyword bids after creation and the card (the owner wanted to replace it first) are open.

**Checked 2026-12-29, morning:** campaign 2145436000 is running („Laufen“), 10 €/day, ends 2027-01-04 00:00; all 17
keywords are running with the bids above; 0 impressions and 0.00 € so far (Apple's reports lag by about three hours). The
owner has replaced the card on file.

**Default bid raised 2026-12-29 (owner decision):** ad group „Allgemein“ from 0.30 € to 0.60 € (applies to Search Match
only); the 17 keyword bids are unchanged.

**First day, 2026-12-29 about 15:20:** 7.72 € of 10 €, 343 impressions, 12 taps (0.64 €), 5 installs (1.54 €). „parkplatz
zugeparkt“ brought 4 installs for 3.18 €, „falschparker app“ 1 for 2.77 €. **Set the report range to „Heute“:** the
default „Letzte 7 Tage“ leaves out the current day, so it showed 0 for everything (the zeros noted this morning came from
that view). Irrelevant search terms so far, impressions only and no cost: easy park, handyparken münchen, mobilet parken.

**Negative keywords added 2026-12-29 (owner decision):** easy park, handyparken and mobilet parken, broad match, on
campaign level (12 negatives in total; the first nine sit on the ad group).

**Android campaign, 4 days from 9:00 (2027-01-02, owner's request: 15 €/day):** campaign 24647496391 now ends on
2027-01-05. App campaigns have no ad schedule, so two daily automated rules, for this campaign only, switch it:
„Android Start taeglich 9 Uhr“ (enable, 9:00 to 10:00 CET) and „Android Pause taeglich 23 Uhr“ (pause, 23:00 to
24:00, so that nothing is spent right after midnight). Paused by hand on 2027-01-02 at about 6:20 (10.04 € already
spent that day); the 9:00 rule starts it again. **Open: the budget is still 10 €/day.** Google asks for „Confirm it's
you“ before a budget change, which is the owner's step; then set 15 €. Before extending the campaign after
2027-01-05, remove both rules or keep them on purpose.

## 81. New store screenshots (2026-12-16)

Eight connected screenshots (premium redesign, „Sie“, real app screens, the real stock sticker) were approved by
the owner. Sources and the reproducible build live in `.local/marketing/app-store-2026-12/` (git-ignored: AI photos
and app screenshots; `node .local/marketing/app-store-2026-12/src/build.mjs`, master canvas `src/master.html`).

- **Google Play:** the five old phone screenshots replaced by the eight new ones (1440 × 2560), screenshots 01, 02,
  04, 07 and 08 declared as „created or edited using AI“ (they contain AI photos), sent for review 2026-12-16.
  Managed publishing is on: after Google's approval the owner presses „Publish“.
- **App Store:** a released version's screenshots cannot change, so version **1.5.0** was created in App Store
  Connect (Prepare for Submission) and holds the eight new screenshots in the required slot „iPhone with Dynamic
  Island (medium display)“, 1206 × 2622 (all other iPhone sizes scale from it). They go live only with the 1.5.0
  release: a 1.5.0 build is needed (1.4.0 (15) cannot be attached to 1.5.0), plus „What's New“ before submitting.

**§80 addendum – more assets from the team's Drive folder „Videos (final)“ (2026-12-16):** 9 finished ad images (4:5: Zugeparkt,
Licht brennt, Produkt, Ohne/Mit, Angebot, App & Website, Marke; 1:1: App & Website, Marke) plus two 1200×628 versions
(Zugeparkt, Angebot, blurred background) were added: the Google Ads draft now has **17 images, 10 videos**, ad strength
„Good“ (Google asks for one more landscape video for „Excellent“). New unlisted videos: youtu.be/8AWi94rw630 (Finale
16:9), shorts/Hg4k_QrAsUU (Finale 9:16), youtu.be/IjSlDc3sLuA (Spot „Ihr Auto spricht nicht“ 16:9),
shorts/05zj6RUBy9k (same, 9:16), all marked „KI verwendet“. **YouTube's daily upload limit** of the unverified
channel stopped the rest; still to upload (compressed under 10 MB in `apps/mobile/assets/store/ads/drive/up/`, git-ignored):
folge01/03/05/08 (series), alien-30s, geheimagent-30s, product-hero v2 (9:16 + 16:9), spot-ohne-mit (9:16 + 16:9).
Left out on purpose: the „Frozen“ clips and poster (Disney title) and the 4:5 duplicates.

**§80 addendum – app campaign rebuilt in the second Ads account (2026-12-17, owner instruction):** account
673-601-8891 is not reachable from the Google account used in Chrome; that account reaches only **ParkShield
205-243-7146**, which also holds a paused Display test campaign („ParkShield | Display | DE | Traffic | Test 01“,
20,62 € spent 2026-12-14…16, 0 conversions) and an unfinished Performance Max draft. The owner chose to rebuild
the app campaign there: draft **„DE – Android – Installationen“** (`de.parkshield.app`, Germany presence only,
German, install volume without target CPI, 5 €/day), 5 headlines (Zugeparkt? Halter erreichen · Ihr Auto ist
erreichbar · Ihre Nummer bleibt privat · QR-Aufkleber fürs Auto · Licht an? Sofort Bescheid), 5 descriptions
(„Sie“), the 10 unlisted YouTube videos above, 4 images from `.local/marketing/google-ads` (landscape/square
„Licht“ and „Sticker“), audience signal „Autofahrer DE – Parken & Falschparker“ (custom segment with 12 search
terms, partly rejected by Google policy → „Eligible (Limited)“, EasyPark and ADAC Pannenhilfe as similar apps, Auto
Enthusiasts). Ad strength „Good“; draft survives a reload. **Not published. Open:** (1) „Account paused – complete
advertiser verification“ (owner, Start here banner); (2) the bidding step says the app has no download conversion
action, although „ParkShield (Android) installs 2026-12-17…“ exists (Primary, awaiting conversions); re-check after
the verification, else link the Play account under Tools → Linked accounts; (3) billing; (4) the 9 Drive ad images
were not added (not on this machine; `apps/mobile/assets/store/ads/` is gone here).

**Budget cap (2026-12-17, owner decision):** the campaign spends only the account's existing **credit of 40,05 €**
(December payments 60,04 € minus 19,99 € net cost; it is the duplicate payment, so no refund request as well):
**8 €/day, start 2026-12-17, end 2026-12-21** (5 days, at most 40 € charged). The dates only count while the
campaign runs: if the advertiser verification takes longer, move start and end so the window stays 5 days. With
this cap the 400 € sign-up offer (spend 400 € by 2027-02-14) will not be reached. The paused Display test campaign
was removed later the same day, so nothing else can use the credit.

**Published (2026-12-17, owner instruction after his advertiser verification):** the first draft kept failing on
„Select a download conversion action“ (its app link was broken after a reload), so a **new** campaign was built and
published: **„DE – Android – Installationen (Start)“** (Ads campaign id 24647496391), same settings, texts, 4 images,
10 videos and audience as the draft, conversion „ParkShield (Android) installs 2026-12-17T15:00:18.474“,
**8 €/day, 2026-12-18 → 2026-12-22** (start moved to the 18th so the ad review fits and all 5 days are full days;
at most 40 € of the 40,05 € credit). Status after publishing: Enabled / Pending (start date ahead). The review page
showed „An error occurred / Could not find the entity“ (the optional custom store listing could not be loaded);
publishing worked anyway. The broken draft „DE – Android – Installationen“ and the old Performance Max draft were
discarded the same day (owner instruction), and so was the paused Display test campaign (removed; its spend stays
in the reports). The account now holds only the live app campaign. After 2026-12-22: read installs and cost per
install and decide on a next budget with the owner.

**Budget raised (2026-12-18, owner instruction „13 € for 3 days“):** first day live: 704 impressions, 24 clicks,
**5 installs**, 8,19 € spent (≈ 1,64 € per install), status Eligible (Learning). The owner chose „today + two
days“ so the total stays inside the 40,05 € credit: **13 €/day, end date moved to 2026-12-20** (18th–20th, about
39 € in all; a full 19th–21st would have been ≈ 47 € and ≈ 7 € charged to the bank account). Saving asked for
Google's „Confirm it's you“ step, skipped for now; it can only be skipped **until 2026-12-30**, so the owner must
confirm his identity in Google Ads before then. After 2026-12-20: read installs and cost per install.

**Two Google Ads accounts advertise the app (checked 2026-12-19):** besides the credit-funded campaign above
(Ads account 205-243-7146: 2026-12-18 12 installs / 13,25 €, 2026-12-19 12 installs / 17,44 € by 10 am, then
throttled; about 8 € left of the ≈ 39 € cap for 2026-12-20), a **second Google Ads account of the owner** runs the
App campaign „DE – Android – Installationen“ (3 €/day, started 2026-12-16, **no end date**, paid by direct debit, no
credit). It did well alone (2026-12-17: 8 installs for ≈ 5,60 €) and almost stopped once the 13 € campaign began
(2026-12-18: 1 install / 0,49 €; 2026-12-19: 0,16 €): both bid on the same app and audience, and the stronger
campaign wins. Owner decision 2026-12-19: leave both as they are; the 13 € campaign ends by itself after 2026-12-20
and the 3 € one then runs alone. Next: from 2026-12-21 read its cost per install and decide on its budget (5–7 €/day
suggested). Keep the app in **one** account only from then on (Google's „Unfair advantage“ policy), and remember
the second campaign keeps charging the bank account until it is paused.

**Android campaign renewed (2026-12-21, owner decision):** „DE – Android – Installationen (Start)“ in Ads account
205-243-7146 (Chrome `authuser=0`, and222row) runs again at **8 €/day with no end date** (it had ended 2026-12-20 after
30 installs for 47,34 €; the 40,05 € credit is used up, the bank direct debit pays, balance 7,18 € due 2027-01-01).
Videos: the owner uploaded six new 15 s ads unlisted to the Diyar Hussein channel (`ParkShield_YouTube_Ad_15s` and
`ParkShield_Zugeparkt_YouTube_15s`, each 16:9 / 1:1 / 9:16: youtube.com/shorts/hg__piz46Bs, shorts/SQvwkryx7G8,
shorts/8fPR46cpirw, shorts/XH6cpX7ILOQ, youtu.be/Fwa2VXa4aM8, youtu.be/uZD1mGPwmbY; sources in the Drive folder
„google-ads“). The ad now has **9 videos**: these six plus the three 30 s „Erreichbar ohne Handynummer“ (the only old
videos with installs); the 19 s, 35 s and 50 s ones were removed (no installs). The Diyar Hussein Google account is
not signed in to Chrome any more (only and222row and fplcopilot.review), so new uploads go through the owner.
Compressed copies (< 10 MB) are in `apps/mobile/assets/store/ads/drive/up15/` (git-ignored). Google may spend up to
twice the daily budget on a single day; check cost per install after 3–4 days.
Images (same day, owner's OK): the 4 old images were replaced by **20 new ones** from the Drive folder
„ParkShield-Google-Ads-Bilder“ (8 × 1:1, 6 × 4:5, 6 × 1.91:1; local copies in
`apps/mobile/assets/store/ads/drive/img21/`, git-ignored). Ad strength „Good“ (images 20/20, videos 9/20). After the save
Google marked the ad **„Approved (limited)“ – Misleading Ad Design** (automated check, runs to a limited audience):
checked the same evening: all 20 images are „Eligible“; the one disapproved asset was the **video
„ParkShield YouTube Ad 15s 16x9 upload“ (youtu.be/uZD1mGPwmbY)**, whose cover frame shows an iOS-style notification
banner. It was removed from the ad (now 8 videos); the ad status may show „Limited“ until Google re-reviews. Its 1:1
and 9:16 versions stayed approved. Do not use mock system notifications in ad cover frames (a custom YouTube thumbnail
without the banner may make the 16:9 version usable again). The iOS campaign „DE – iOS – Installationen“ (673-601-8891,
10 €/day) got the same verdict after its review (32 of 33 assets approved, all 20 images); the same video was removed
there too (now 5 videos).
Budget (owner decision 2026-12-22): the Android campaign goes to **10 €/day from 2026-12-23** through the one-time
automated rule „Android Budget 10 EUR ab 23.12.“ (Tools → Bulk actions → Rules, rule id 63266957, runs 2026-12-23
00:00–01:00 CET, e-mail to the account owner on changes or errors). Check the campaign budget shows 10 € afterwards.
**2026-12-24 (owner request):** the rule had run (10 €). The Android budget is now **33 €/day for three days
(2026-12-24 to 2026-12-26)**; the one-time rule „Android Budget zurueck auf 10 EUR ab 27.12.“ returns it to 10 €/day on
2026-12-27, 00:00–01:00 CET. Numbers then: Android 48 installs / 75,68 € in total (2026-12-21 to 23: 16 installs /
27,50 €); iOS (673-601-8891) 1 counted install / 129 clicks / 29,66 € since 2026-12-21, still learning (only users who
agree on `/messung` are counted). The iOS budget was raised by hand to **33 €/day on 2026-12-24 with no end date and no
return rule**. Google's „Confirm it's you“ in 205-243-7146 was skipped; it is mandatory after 2026-12-30.

**Google Ads promotions (checked 2026-12-21, Billing → Promotions):** both accounts have the same offer „Get €400 credit
for spending €400“, **expiring 2027-02-14**: 205-243-7146 (Android) had spent 66,18 €, 673-601-8891 (iOS) 7,10 €. The
credit comes only after 400 € of real ad spend in that account by the deadline; at 8 €/day (Android) and 10 €/day
(iOS, once it runs) both accounts would reach it. Do not raise budgets only to hit the threshold.

**iOS 1.5.0 (16) submitted for App Review (2026-12-16, ~23:07 local, owner instruction „submit it apple store“):**
built from `main` (`42397cf`; the app is 1.4.0 plus the version number) with
`eas build -p ios --profile production --auto-submit-with-profile=testflight` (EAS build `3178d5f2`, submission
`4df43c8e`), build **16** attached to version 1.5.0, „What's New“: „• Wartungsupdate: kleine interne Anpassungen.“,
review notes kept from 1.4.0, **manual release**, status „Waiting for Review“. After Apple's approval: press
„Release This Version“ (owner), tag `app-v1.5.0` = `42397cf`, then open 1.6.0 on `main` (§49). Until then
`main` must not change `version`. Android needs no 1.5.0 build: its new screenshots are a store listing change
only.

**Google Ads campaign live (2026-12-16):** the owner added the payment details; „DE – Android – Installationen“
(campaign id 24638509661) is **Enabled, Eligible (Learning)**, 5 €/day. The remaining 10 videos still wait for
YouTube's „Erweiterte Funktionen“ on the channel (status „Berechtigt“, not yet „Aktiviert“: video check, ID or channel
history unlocks more uploads per day); then upload unlisted and add them under the campaign's assets.

## 82. Sign-up counters, e-mail-only sign-up, demo with a guided tour (2026-12-18)

**Why:** about 117 store downloads by 2026-12-17 (104 iOS, 13 Android), but only 14 accounts started the sign-up
and none paid for real (read-only count on production). Owner decisions the same day: count the steps
anonymously, sign up with the e-mail only, ask for the SMS number after the payment and only with consent, ask
for name and address only with a sticker order, send the welcome letter only with a sticker order, and let people
try a demo with a moving guided tour before paying. The lawyer approved the changed texts (`LEGAL_REVIEW.md` §21).
Plan: `docs/superpowers/plans/2026-12-18-signup-funnel-demo.md`.

**Built (all on `main`, tests green: API 851, app 290, i18n, typecheck, lint, format):**

1. **Anonymous step counters.** `POST /v1/app/funnel` (public, `@SkipCsrf`, rate limit `funnel.ip` 300/h on the
   truncated IP), table `funnel_counts` (day, step, platform, app_version, count; migration
   `20261219000000_funnel_counts`), steps in `packages/shared/src/funnel.ts`. The app sends each step once per
   install (`apps/mobile/src/lib/funnel.ts`, list kept in SecureStore `ps.funnel`, survives sign-out). Ops
   dashboard: „Anmelde-Schritte (anonym)“, 7 and 30 days per platform (permission `customer.read_masked`).
2. **E-mail-only sign-up.** Checkout, renewal and store prepare no longer answer `profile_incomplete` /
   `phone_required`; Stripe is prefilled only when a profile exists. `DELETE /v1/channels/sms` removes the number
   (consent withdrawn, audit `user.phone_removed`). Without a number the escalation sweep clears `sms_due_at`
   (no `sms_sent`), the alert detail shows no planned SMS, protection counts e-mail, app and tested decal only.
   App: the gate never opens `/profil`; sign-up = e-mail code (1/2) → Face ID offer → paywall (2/2); after the
   payment the new screen `/benachrichtigung-einrichten` asks for notifications, then the optional SMS number
   (consent checkbox, „Ohne SMS weiter“), then `/erfolg`. `/profil` is the optional „Ihre Angaben“ form; the
   number can be removed under „Benachrichtigungen“; the set-up guide has no phone step.
3. **Welcome letter only with a sticker order.** `welcome_letter.check` waits for a decal order that is not
   `pending_payment`, `canceled` or `refunded` (queued by the free order and by `markPaid`); the letter goes to the
   order's shipping address. The internal payment mail says „Kein Willkommensbrief: noch keine
   Aufkleber-Bestellung“ and sends the letter once it exists (no retries in between).
4. **Texts.** App, website, help, Datenschutz §3 (number optional with consent, name/address for sticker orders,
   anonymous step counts), AGB §1 and price paragraph; `LEGAL_DOC_VERSION` = `2026-12-18`. Store labels in
   `docs/store-listing.md` (Name, Address, Phone now optional) — **the owner still has to change them in App Store
   Connect („App Privacy“) and Play Console („Data safety“)**.
5. **Demo with a guided tour.** `/demo/*` in the app (local data, no API call, no account): protected car with the
   demo sticker (QR to `https://park-shield.de/demo`, pinned by `apps/api/src/letters/demo-qr.test.ts`), the
   finder's view, a real local notification (or the in-app card), the alert with one-tap replies, the end → paywall
   (signed in) or sign-up. Tour overlay `components/tour.tsx` (dimmed screen, pulsing ring, bubble with „Weiter“ /
   „Tour überspringen“, still with reduced motion, announced to screen readers). Entry: welcome slide 1 and the
   last slide („Demo ansehen“), paywall („Erst ausprobieren: Demo ansehen“). Website page `/demo` (noindex).

**Release order (not done yet, needs the owner's go):**

1. Deploy the server first (new tag after `v1.0.18`, migration `20261219000000`): the new app needs the funnel
   route and the checkout without profile; old apps keep working (they still send profile and number).
2. Then the app as EAS Update (JavaScript only, no native change): `npm --prefix apps/mobile run update --
   production --message "…"` for runtime **1.5.0** once iOS 1.5.0 (16) is released (it is in App Review), and the
   Android 1.5.0 build if one is made; `preview` first for a phone test. Builds before 1.5.0 keep the old sign-up.
3. Change the privacy labels in both stores (point 4) and the App Review notes (`docs/store-listing.md`).
4. After a week of ads: read „Anmelde-Schritte (anonym)“ in ops and compare the steps.

**Tested (2026-12-18):** CI green on `bd1151c` (unit and E2E). On the iPhone simulator (Expo Go, local API with
fakes): demo with tour and a real local notification, sign-up with the e-mail only (2 steps), yearly payment, the
alert set-up screen, „Ohne SMS weiter“, and removing a number. On the Android emulator: demo with the tour skipped
and notifications declined (in-app card), sign-up, Lifetime payment, notifications declined then an SMS number
confirmed, a car, the free sticker order with an empty address form; the welcome letter appeared only after that
order, the internal payment mail of the iOS account said „Kein Willkommensbrief“, and `funnel_counts` held every
step per platform. Fixes from the test are in `228dfd3` (tour position, skip button visible, Konto refresh). The
test server runs `bd1151c`; the preview EAS Update for runtime 1.5.0 is published but reaches no phone until a
1.5.0 test build exists.

**Test builds 1.5.0 (2026-12-18)** from `1ec11c8`, profile `preview` (test server, channel `preview`, so the
preview EAS Update reaches them): Android APK (versionCode 18) EAS build `ef4eea27`, iOS internal ad-hoc (build 16,
only the two iPhones in the ad-hoc profile) EAS build `e2ee7376`. Install links are on the build pages in the Expo
dashboard (project `parkshield`, Builds). Next: phone test with these builds, then the release order above.

## 83. Read-only demo with a real test alert (2026-12-18)

The owner rejected the tour demo of §82 on the iPhone (two yellow frames, a fake scanner window). Replaced the
same day by the design `docs/superpowers/specs/2026-12-18-real-demo-design.md` (plan
`docs/superpowers/plans/2026-12-18-real-demo.md`). Owner decisions: a real push from the server, a real alert
(not the sticker test), the §82 release waits for this demo, production does not wait for the lawyer.

- **API** (`apps/api/src/demo`): `POST /v1/app/demo/session` (push token encrypted in Valkey, one hour),
  `GET /v1/app/demo/status` (kill switch `demo.enabled`), the owner side `GET/POST /v1/app/demo/alerts…`
  with `x-demo-session`, `GET /v1/demo/decal.svg`. The scan routes branch on the code `DEMO`
  (`/v1/scan/DEMO`, `/v1/scan/DEMO/alerts` with `demoSession`, `/v1/alerts/:id/status`). Nothing is written to
  the alert tables. Limits `demo.session_ip`, `demo.alert_session`, `demo.alert_ip`.
- **Website:** `/s/DEMO` is the normal scanner page with a demo note; the session comes from `#d=`; without
  one the page explains instead of sending.
- **App:** `lib/demo-mode.ts` (state, coach, session, push), `lib/demo-fixtures.ts` (real API shapes), the
  switch in `lib/api.ts`, `components/coach.tsx` (one card, „Verstanden“), `components/demo-end.tsx`
  („Demo beenden“ in every header). The tour demo (`app/demo/*`, `components/tour.tsx`, `lib/demo.ts`) is gone.
- **Texts:** Datenschutz §3 paragraph on the demo push token, `LEGAL_REVIEW.md` §22.
- **Tests:** API `src/demo` (11), E2E `demo-scan.spec.ts` (3), app `demo-mode.test.tsx` (13); full app suite
  295 green.
- **Review fixes (`212ac10`):** sign-out inside the demo only leaves the demo; a real alert push ends the
  demo; one session per demo; empty answers for screens without demo data; a failed demo push is reported;
  a demo hiccup never breaks a real status; `/v1/demo/*` past the test server's basic auth.
- **Deployed 2026-12-19:** test server runs `212ac10`; EAS Update `preview` (runtime 1.5.0) Android
  `149658d4`, iOS `cc1358ab`, then a second update with the stale-banner fix (below).
- **Device test 2026-12-19 (Android emulator, 1.5.0 preview APK `ef4eea27` + the update, test server):**
  welcome → „Demo ansehen“ → real Start with the demo car and the real sticker, one calm card →
  „Verstanden“ → Fahrzeuge → the car → „Drucken“ refused with the demo text → „Aufkleber testen“ →
  Android permission → „Scan-Seite auf diesem Gerät öffnen“ → the real `/s/DEMO` page with the demo note
  → „Licht brennt noch“ → sent and delivered → a **real FCM push** („Neue Warnung zu Ihrem Fahrzeug …“) →
  tap → the real alert screen with the reply card → „Ich komme“ → the last card („Jetzt schützen“ /
  „Weiter umsehen“) → the scanner page shows „Der Fahrzeughalter ist unterwegs“. Found and fixed: an old
  error banner stayed after a successful test (`start()` clears it now). Not tested: a real iPhone (the
  simulator gets no push); that needs the 1.5.0 ad-hoc build on one of the two registered iPhones.
- **Next:** iPhone test by the owner, then production together with §82.
- **iPhone test 2026-12-19 (owner and partner, 1.5.0 ad-hoc build `e2ee7376`):** (1) the first start showed the
  old tour demo, the next start the new one: expected with EAS Update (`fallbackToCacheTimeout: 0`, the build's
  own bundle runs first while the update downloads). The same will happen to store users if 1.5.0 ships with an
  old bundle, so the release should be a **new store build** made from the current `main`. (2) A phone that had
  ParkShield before (the `onboarded` flag survives in the iOS Keychain) opens on „Anmelden“, without the welcome
  slides and their „Demo ansehen“: the sign-in and sign-up screens now offer „Demo ansehen“ too.
- **Owner requests 2026-12-19 (after the iPhone test):** „Demo beenden“ is a filled blue button with a close
  mark (the text link was overlooked); the coach card shows its text as short slides (dots, „Weiter“ or a
  swipe, „Verstanden“ only on the last slide); „Vertrag, Verlängerung und Widerruf“ on the paywall is centred.
  Preview updates published; checked on the Android emulator (the centred paywall title by its unit test, the
  demo account has a plan and shows no checkout).
- **Demo bar (2026-12-19):** „Demo beenden“ looked different on every iOS screen inside the native headers, so it
  is now one fixed bar above the navigation („Demo – Beispieldaten“ + the filled button), the same everywhere
  (`components/demo-end.tsx`, `app/_layout.tsx`). iOS: the bar takes the status bar area and the screens get no
  top inset. Android: native headers always keep the status bar free (edge-to-edge since SDK 35, not
  switchable in react-native-screens), so the bar lies over that space and the screens start one bar lower.
  Checked on the iPhone simulator and the Android emulator (Start and the car screen).

## 84. Short chime for alerts, app 1.6.0 (2026-12-19)

Owner request after the iPhone test: an alert sound that is hard to miss. Three variants were made and sent to the
owner; he chose the rising three-tone bell and asked for about one second.

- **Sound:** `apps/mobile/assets/sounds/ps_alarm.wav` (0.94 s, mono 44.1 kHz, G5–B5–E6 bell tones), made by us
  with a small script (no third-party audio, no licence). Deliberately no siren: a driver could take it for an
  emergency vehicle. iOS plays it at the ringer volume; silent mode and Focus still mute it (Critical Alerts need
  an Apple entitlement only for emergency/health apps).
- **App 1.6.0:** the sound is native (bundled by the expo-notifications plugin), so `version` is **1.6.0** (new
  runtime). Android channel **`alerts_v3`** with `ps_alarm.wav` (a channel never changes its sound); 1.6.0+
  deletes `alerts_v2`, so „Warnungen“ is listed once (`lib/push.ts`, `lib/config.ts`).
- **API:** `alertSoundFor()` sends `alarm` to app ≥ 1.6.0 (`alerts_v3` / `ps_alarm.wav`), keeps `alert` for
  1.4.0–1.5.x (`alerts_v2` / `ps_alert.wav`) and the default for older builds (`notifications/app-version.ts`,
  `providers/fcm.ts`). Test server deployed with it.
- **Release order (owner 2026-12-19):** builds go to **TestFlight** (profile `testflight`, test server) and
  **Google Play internal testing** (profile `play-internal`, AAB); production only after the owner's test.
  The iOS 1.5.0 (16) store submission is superseded by 1.6.0 (it has neither the new sign-up JS nor the sound).
- **iPhone push note (2026-12-19):** after a reinstall the first pushes to the new token came late; Firebase
  (APNs key `Z22236B9W8`, team `XQBQ457KCW`, development and production) and the build were checked and correct.
- **Builds 1.6.0 (2026-12-19), test server, channel `preview`:** iOS **1.6.0 (18)** EAS `a7c9c6d9`, profile
  `testflight`, auto-submitted; in TestFlight („Ready to Submit“, internal group „Team (Expo)“). Android
  **1.6.0 (19)** EAS `4d33b37d`, profile `play-internal` (AAB); the owner uploads it to Play **internal testing**
  by hand (a draft release was opened in the Play Console; the browser upload tool takes at most 10 MB).

- **Production release 1.6.0 (2026-12-19, owner instruction „send to production“):**
  - CI was red since the demo (Semgrep `regex_dos` on the demo alert path in `apps/mobile/src/lib/api.ts`, a
    false positive: anchored, fixed 36-character class). Suppressed with a reason above the line where the finding
    starts (`617e097`); CI fully green.
  - Extra production backup by hand before the deploy (restore check ok, 76 tables).
  - **`park-shield.de` runs `v1.0.19` (= `617e097`)**: §82 (funnel counters, e-mail-only sign-up, welcome letter
    only with a sticker order), §83 (read-only demo, `/s/DEMO`, `/v1/app/demo/*`, `/v1/demo/decal.svg`) and §84
    (alarm chime for app ≥ 1.6.0). Migration `20261219000000_funnel_counts` applied; `/v1/ready`, home page,
    `/s/DEMO`, demo status (`enabled: true`), demo decal and the Apple app-site file answer 200; no errors in the
    API and worker logs.
  - **Store builds 1.6.0 from `6653e96`** (profile `production`, server `park-shield.de`, channel `production`; the
    app is the same as `617e097` but for a comment): iOS **1.6.0 (19)** EAS `3237009c`, uploaded with `eas submit
    --profile testflight`; Android **1.6.0 (20)** EAS `17700792` (AAB, `~/Downloads/ParkShield-1.6.0-20-production.aab`
    on the owner's Mac), uploaded by hand to Play **production** (Germany).
  - App Store Connect: version **1.6.0** created (1.5.0 was already live), German „What's New“: „• Erst
    ausprobieren: Die Demo zeigt die echte App mit Beispieldaten – mit einer echten Test-Warnung auf Ihr Handy.
    • Schneller starten: Die Anmeldung braucht nur noch Ihre E-Mail-Adresse. Die Handynummer für die SMS ist
    freiwillig. • Neuer Warnton: ein kurzer, gut hörbarer Klang für ParkShield-Warnungen. • Kleine Verbesserungen
    und Fehlerbehebungen.“; a 1.6.0 paragraph on the demo appended to the App Review notes; manual release.
    **Pick build 19, never 18** (18 is the TestFlight build against the test server).
  - **Submitted for App Review 2026-12-19, 03:42** (1.6.0 build **19**, manual release). The App Review notes got a
    short 1.6.0 line on the demo (the field had only ~250 characters left); its item 5 still says sign-up needs a
    German mobile number, which is no longer true: shorten the old notes before the next version.
    Google Play: a production release draft is open in the Play Console; the owner drags
    `ParkShield-1.6.0-20-production.aab` into it, adds the same release notes and sends it for review.
  - **Automatic release (owner 2026-12-19):** Android 1.6.0 (20) was sent to Play review by the owner (production,
    full rollout); **managed publishing switched off** in the Play Console (nothing else was waiting), so it goes live
    as soon as Google approves it. iOS: the owner switched „App Store Version Release“ to „Automatically release this
    version“ himself (2026-12-19), so 1.6.0 (19) goes live on approval too. After both are live: tag `app-v1.6.0` =
    `6653e96`, `version` 1.7.0 on `main`.
  - App Privacy labels need no change: name, phone and address were already declared as collected; optional
    collection is still collection, and the anonymous step counts are not linked to anyone.
  - After approval (§49): Release, tag `app-v1.6.0` = `6653e96`, raise `version` to `1.7.0` on `main`.

## 85. iOS Google Ads campaign with opt-in install measurement (2026-12-19, app 1.7.0)

**Owner decision 2026-12-19:** stop the 3 €/day Google Android campaign and the 5 €/day Apple Ads campaign and put
the 8 € into **one Google Ads app campaign for iPhones**, built properly (best videos and images by Google's own
asset ratings, iPhone screenshots, new texts). Google needs an install signal from the app, so the iOS app gets
Google Analytics for Firebase, **only after consent** (owner: „mit Sammlung der Einwilligung“; the lawyer approved
the library in advance). Design `docs/superpowers/specs/2026-12-19-ios-google-ads-design.md`, plan
`docs/superpowers/plans/2026-12-19-ios-google-ads.md`, legal notes `LEGAL_REVIEW.md` §23.

**Done 2026-12-19:**
- Google Ads (Chrome `authuser=2`, account of `fplcopilot.review`): „DE – Android – Installationen“ (3 €/day,
  12 installs for 7,55 €) **paused**. Apple Ads „DE – Suche – Allgemein“ (5 €/day, 6 installs for 8,03 €) **still
  running on purpose** until the Google iOS campaign starts, so iPhones are never without ads.
- Code on `main` (version still 1.6.0; 1.6.0 (19) is in App Review):
  - `apps/mobile/src/lib/ad-measurement.ts`: the only place that talks to Firebase Analytics; choice stored in
    the app's own files (deleted with the app); „Zustimmen“ → consent granted (ad personalisation denied) +
    collection on; „Ablehnen“ → off, denied, `resetAnalyticsData`. Test guard: no other file imports the
    package, no user id / properties / events (fallback `ad_consent` behind `CONSENT_EVENT_FALLBACK`, off).
  - `/messung` (`apps/mobile/src/app/messung.tsx`): asked once on a fresh iOS install before the welcome slides
    (routing `gateTarget` `askMeasure`); reachable later from „Datenschutz-Einstellungen“ (welcome slides,
    sign-in) and Konto → Daten (card „Werbemessung (Google)“ → „Ändern“).
  - Native: `@react-native-firebase/analytics` 27.1.1, plugin option `ios.withoutAdIdSupport` (FirebaseAnalyticsCore,
    no AdSupport, no ATT), linked on **iOS only** (`apps/mobile/react-native.config.js`), `firebase.json`
    collection off + all consent defaults denied + SKAdNetwork registration, `SKAdNetworkItems`
    `cstr6suwn9.skadnetwork` in `app.config.ts`.
  - API/shared: funnel steps `measure_yes` / `measure_no` (anonymous counts on the ops dashboard).
  - Privacy policy new §4 `#werbemessung` (de/en), Google in the recipients, „kein Tracking“ → „kein Tracking ohne
    Ihre Einwilligung“ (website, app, App Store description), `LEGAL_DOC_VERSION` 2026-12-19. App Store privacy
    labels for 1.7.0 listed in `docs/store-listing.md`.

**Next steps (in this order):**
1. ~~Deploy `main` to the test server~~ — **done 2026-12-19: test server runs `86f5313`** (two tries hung while the
   server pulled the new `node:24-slim` base layer from Docker Hub; a separate `docker pull` on the server fixed it).
   Still open: a production tag with the funnel steps and the privacy text before 1.7.0 goes live.
2. ~~Firebase console: enable Google Analytics~~ — **done 2026-12-19** (owner accepted the terms): GA4 property
   `571066423` (account „Default Account for Firebase“, location Germany, iOS stream `16587012641`; the Android
   stream exists but the Android app sends nothing). Data sharing all off, event and user data retention
   **2 months** (reset on new activity off), Google signals off, granular location and device data off, marketing
   e-mails off. In Chrome the Firebase account „dodo“ was `/u/3/` that day (the index moves; pick it in the
   account switcher). The `GoogleService-Info.plist` downloaded after enabling is **identical** to the one in use
   (it still says `IS_ANALYTICS_ENABLED false`, a legacy key the runtime does not use; collection is controlled by
   `FIREBASE_ANALYTICS_COLLECTION_ENABLED` / `setAnalyticsCollectionEnabled`), so neither the EAS secret file nor
   `apps/mobile/firebase/` changed. Step 5 proves it on the TestFlight build.
3. ~~**Owner step:** admin rights on both sides~~ — **done 2026-12-19:** the owner invited the Firebase account
   „dodo“ as Admin in Google Ads `673-601-8891` (account „ParkShield“; in Chrome the Ads session needs
   `https://ads.google.com/nav/selectaccount?authuser=<dodo index>`).
4. ~~Link~~ — **done 2026-12-19:** GA4 property `571066423` ↔ Google Ads `673-601-8891` (Analytics → Admin →
   Product links → Google Ads links; personalised ads **off**, access to Analytics features in Ads on, linked by
   dodo). **The iOS `first_open` import is still open:** Google Ads' conversion wizard („Conversions in einer
   App“) only offers the account's existing app, the Android one (its source must stay Google Play: the wizard
   swaps it to Google Analytics if saved — do not save it there). Import the iOS event when the iOS app is chosen
   in the campaign wizard (step 7) or under Goals once the iOS stream (`16587012641`) has sent its first data
   from the 1.7.0 TestFlight build (step 5). The Android conversion „de.parkshield.app (Android) installs …“
   (Google Play) stayed unchanged.
5. ~~After 1.6.0 is released: tag `app-v1.6.0` = `6653e96`, `version` 1.7.0~~ (done 2026-12-19: iOS 1.6.0 (19)
   „Ready for Distribution“). **TestFlight build 1.7.0 (20)** done 2026-12-19: EAS `5a527a36` (commit `86f5313`,
   profile `testflight`, test server), auto-submitted (submission `c4fbf308`). Checked in the EAS build log:
   `FirebaseAnalyticsCore` / `GoogleAppMeasurementCore` linked, **no AdSupport, no IdentitySupport**, and the
   built Info.plist has `FIREBASE_ANALYTICS_COLLECTION_ENABLED = NO`. Still open on a real iPhone: the checks
   below. **On-device check 1 (owner's iPhone, 2026-12-19): passed** — after „Abmelden“ and the update the
   consent screen came first; after „Zustimmen“ GA4 Realtime showed `first_open` (key event), `session_start`
   and `user_engagement` only (no `screen_view`, no `ad_consent`), so **`first_open` arrives after delayed
   consent and `CONSENT_EVENT_FALLBACK` stays `false`**. `measure_yes` was not counted on the test server at
   first (the consent was probably given before the deploy finished, so the old API answered 400); the next
   app start re-sends it (`syncAdChoice`). **On-device check 2: passed** — after an app restart the test server
   counted `measure_yes` 1 (re-sent at start, as designed); after Konto → Ihre Daten → „Ändern“ → „Ablehnen“ it
   counted `measure_no` 1, and while the owner then used the app and sent it to the background twice, GA4
   Realtime stayed at `user_engagement` 7 / `session_start` 1 / `first_open` 1 with **0 active users in the last
   5 minutes**: nothing reaches Google after „Ablehnen“. TestFlight build
   (`--profile testflight`) and the checks: no request before consent, `first_open` after „Zustimmen“ (else
   `CONSENT_EVENT_FALLBACK = true`), nothing after „Ablehnen“, no ATT prompt, no AdSupport in the binary,
   `FIREBASE_ANALYTICS_COLLECTION_ENABLED = NO` in the built Info.plist, and **every event in DebugView**
   compared with the privacy texts and labels (`docs/store-listing.md`). Before submitting: the owner/lawyer
   question whether the Google Ads install import counts as Apple „tracking“ (`LEGAL_REVIEW.md` §23).
6. App Store Connect: privacy labels + description, production build 1.7.0, submit with manual release.
7. Campaign „DE – iOS – Installationen“: assets from the paused Android campaign's asset report, images from the
   iPhone screenshots, 5 headlines ≤ 30 / 5 descriptions ≤ 90 characters, Germany, German, 8 €/day, start =
   release day. Launch day: release 1.7.0, campaign starts, **pause Apple Ads**. Day 7: installs, cost per
   install, consent rate (`measure_yes` / `measure_no`).

## 86. App redesign 2027 (2026-12-19/20, being built on `main` for 1.7.0)

**Why:** about 117 downloads, 14 sign-up starts, no real payment (§82). The owner compared the app with a QR-scanner
app that sells 9,99 €/week and feels ours looks old, plain and „unprofessional“, the car on Start most of all.
Owner decision the same day: **no free trial** (fear of codes copied onto cheap sticker paper).

**Looked at** (iPhone simulators, Expo Go, test server): the five welcome slides, sign-in, the demo Start screen and
the paywall, light and dark.

**Findings (most important first):**

1. **Clip-art illustrations** (`components/art.tsx`: `CarArt`, `OnboardingArt`): flat shapes, black outlines, a
   pale circle behind. The car on Start is the hero of the app and looks like a children's book. Ads, store
   screenshots and the website already use realistic photos/videos and the dark navy look (§28, §65–69, §78, §81);
   the app opens white and flat, so the ad promises more than the app shows.
2. **No mood or depth:** white background (dark only with the system setting), no gradient, glow, shadow or motion.
   The competitor uses dark navy with a soft radial glow behind a tilted phone, and the picture animates.
3. **Too much text:** every slide has a centred headline plus 4–6 grey lines; the price slide carries the contract
   renewal text. The competitor shows one big left-aligned headline with one coloured word and one short line.
4. **The flow reads like work:** 5 slides, one of them a 4-step to-do list (account, plan, order, glue, test), then
   e-mail, code, Face ID offer and the paywall. The competitor: 2 slides, paywall, app.
5. **Start screen looks like an admin panel:** one bordered card with many equal-weight parts (pills „Geschützt“ and
   „aktiv“, grey plate, small sticker, outlined button), no single focus.
6. **Dated controls:** flat tab bar and thick outlined secondary buttons; the competitor uses a floating glass tab
   bar and pill buttons with an arrow.

**Keep:** contrast and accessibility, the brand colours, honest texts, the demo.

**Proposed direction (not approved):** dark navy as the app's look (at least welcome, paywall and Start), realistic
car/sticker imagery or a short looped video instead of `CarArt`/`OnboardingArt` (the owner's own car photo stays the
first choice on Start), one headline and one line per slide, three slides at most (the 4 steps move after the
payment), a Start hero with one clear status and one action. Next step: a visual mock-up for the owner before any
code change.

**Dev config:** `.claude/launch.json` → `mobile-metro-test` runs Metro with the API on the test server, so a
simulator run never adds to production's anonymous step counts (`funnel_counts`).

**Mock-up built (2026-12-19, owner approved the direction and „paywall first“):** a Claude Design canvas „ParkShield App
– Redesign 2027“ (private artifact of the owner, link in the chat) with **35 phone screens** in six rows: 1 first
impression (iOS ad-measurement consent `/messung` with two equal buttons, 3 welcome slides, sign-in), 2 paywall first
→ e-mail + code → Face ID → notifications → optional SMS → welcome, 3 car set-up (photo, free sticker order, ordered,
test by QR **or NFC**), 4 daily use (Start, lock-screen push, alert with one-tap replies, chat, alert list, „Bin gleich
zurück“, Start without plan), 5 vehicles (detail with QR and NFC status, lock code, print), 6 account (Konto,
Abo, notifications, Ihre Angaben, Datenschutz with „Werbemessung (Google)“, help, cancel with „Jetzt kündigen“).
Dark navy, glass cards, pill buttons, floating tab bar, Plus Jakarta Sans + Inter; most screens are clickable.
Photos made with Gemini (Nano Banana 3, owner's Gemini account): a car at blue hour, an owner walking to the car,
headlights left on, and three shots with the **real 80 × 80 sticker** as reference (NFC tap, sticking it inside the
windscreen, sticker with envelope). The sticker image comes from `layoutStockSticker` + `renderSvg` (format `80x80`);
`apps/mobile/assets/sample-decal.png` and `apps/web/public/images/sticker-nfc.svg` show **older** designs and should be
re-rendered before they reach the redesigned app. Every check-mark shield was replaced by the real logo. The hero car
looks like a real brand model: regenerate it without a recognisable badge before using it in ads or the store.
Copy in the mock-up is new and shorter; legal texts (consent, paywall, cancel) need the lawyer before they ship.
**Not built in the app.** Next: owner review on the canvas, then a design doc and plan for the app (and, separately,
the „pay before e-mail“ change in the sign-up and billing flow).

**Demo row added (2026-12-19, owner: „ما شفت زر انهاء الديمو والخطوات الشرحية“):** row 7 on the canvas, five screens
of the read-only demo with a fixed **yellow demo bar** („Demo – Beispieldaten“ + dark „Demo beenden“ button) on every
screen and the light **coach card** with the app's real texts (`coachWelcome1`…`coachTry3`, `coachReply1`…`3`,
`coachDone`, dots, „Weiter“ / „Verstanden“): Start with 5 slides (the „Fahrzeuge“ tab gets a ring from slide 3), the
car with a tip on „Aufkleber testen“, the finder's page `/s/DEMO` with the demo note, the alert with 3 reply slides,
and the end card „So schützt ParkShield Ihr Auto.“ with „Jetzt schützen“ / „Weiter umsehen“. Every „Demo ansehen“ on
the canvas now opens this row.

**Alert photos in the mock-up (2026-12-19, owner request):** the finder's page has the photo row (one photo added,
„Foto 2“ tile, the real notice „Nur das Auto – keine Personen oder fremden Kennzeichen“), and the owner's alert
screens show the finder's photo as a thumbnail („1 Foto · wird nach 30 Tagen gelöscht“). In production the feature is
still off (`ALERT_PHOTOS_ENABLED`) until the launch checklist in `docs/status.md` §4a is done (privacy section
`/datenschutz#warnfotos`, DPIA decision).

**Animated intro (2026-12-19, owner request):** new first artboard „1.0 Intro beim Öffnen“ (row 1 moved one frame to
the right): navy screen, a blue glow opens, the real shield scales in, the QR squares pop in one by one (yellow one
with a glow), a light sweep crosses the shield, three NFC rings spread out, then „ParkShield“ and „Ihr Auto ist
erreichbar.“ slide up, with a thin progress line; about 2.5 s, everything stops before 5 s, and with reduced motion it
shows the final frame at once (WCAG rule in AGENTS.md §8). Building it in the app: the native launch screen (Expo
splash) must show the same navy and shield as the intro's first frame, so the hand-over is seamless; the animation
then runs in JavaScript (e.g. Reanimated) and leads to `/messung` or the welcome slides.

**Design doc and plan written (2026-12-19, owner: „Yes, write the plan“):**
`docs/superpowers/specs/2026-12-19-app-redesign-2027-design.md` and `docs/superpowers/plans/2026-12-19-app-redesign-2027.md`
(18 tasks in 5 phases plus the 1.8.0 splash). The canvas sources and photos are in `docs/design/app-redesign-2027/`.
Owner decisions: today's two paywall buttons stay (no radio cards); the demo has no ring or spotlight (§83). Calls made
in the doc: always dark; the alert screen shows a type tile instead of a stock photo; Start's one status card picks
open alert › „Bin gleich zurück“ › next set-up step › „Alles ruhig“; the intro never runs before an alert (notification,
deep link, app lock); 1.7.0 ships as tested and the redesign follows as EAS Updates; the hero car is regenerated without
a brand badge before Phase 3. Separate projects, not planned: paying before the e-mail (options A/B/C in the doc) and
the scanner page redesign. Nothing built yet.

**Release change (owner, 2026-12-19, late):** everything ships in **1.7.0**: the redesign (all phases), the native
navy splash and `userInterfaceStyle: 'dark'` (plan Task 18, no longer 1.8.0), the iOS ad-measurement consent (§85) and
pay before e-mail. No EAS Update to `production` between phases; one new 1.7.0 build for TestFlight and Play internal
testing → owner test → production server deploy → production store builds → review. The iOS Google Ads campaign starts
with this 1.7.0. Spec §7 and the plan were updated (`3ccc4c1`). Built subagent-driven: one implementer and one
independent reviewer per task; progress ledger (git-ignored) in `.superpowers/sdd/2026-12-19-app-redesign-2027/`.

**Phase 1 built (2026-12-20, `2d27adf`…`7213e2a`, app tests 43 suites / 359 green, typecheck clean):**
- Task 1: always dark (`useTheme()` returns `dark`; the alerts list and alert card no longer read the system scheme);
  app-only tokens `action` #2563eb, `actionFg`, `glass`, `glassBorder`, `highlight` #60a5fa, `highlightYellow`
  #facc15, `blend()`; status bar light. `userInterfaceStyle` stays `automatic` until Task 18.
- Task 2: pill buttons (56 pt, large 58), glass cards (radius 22), `Title` with a highlighted word, `Chip` with a dot.
- Task 3: `ListRow` with icon tile (blue/yellow/green/red), value and chevron (≥ 60 pt); `Segmented` in glass;
  `StepProgress` shows „1 von 3“ with an optional back button. **New key for the owner's OK:** `stepCount`
  („{step} von {total}“ / „{step} of {total}“).
- Task 4: floating tab bar (pill, radius 35, height 70, yellow badge); tab screens pad by `TAB_BAR_SPACE` (108), so the
  last row clears the bar by 16 pt (no bottom inset) or 38 pt (home indicator).
- Task 5: yellow demo bar (#facc15, text #422006, exit pill #0b1220), light coach card (#f8fafc, text #0f172a, dots and
  buttons #1d4ed8), above the floating tab bar; still no ring or spotlight.
Not checked on a device yet (the release test covers every screen on several sizes).

**Unbranded hero car (2026-12-20):** regenerated in the owner's Gemini from the old photo (same street, blue hour), the
car now has no emblem; goes into the app with plan Task 9.

**Pay before e-mail designed (2026-12-20):** `docs/superpowers/specs/2026-12-20-pay-first-design.md`. Provisional
account (nullable e-mail), 403 `account_not_secured` for everything else, the mandatory „Konto sichern“ step forced by
server state (lawyer: e-mail right after the payment), contract confirmation exactly once after the code, guard so an
existing customer's reinstall purchase never ends their contract (`store_held_by`), and `run_retention()` must stop
deleting paid unverified accounts. **The owner accepted all five recommendations (§12):** „Später“ opens the e-mail
sign-up; ships in 1.7.0 behind `signup.pay_first` (off), switched on after a sandbox run and the lawyer's answers to
§10 Q1–Q3, then 14 days of funnel comparison; an address that already has an account with history joins it
automatically after the code; Lifetime buyers who never verify are kept. Plan: `docs/superpowers/plans/2026-12-20-pay-first.md`
(executes after redesign Task 18).

**Phase 2 built (2026-12-20, `1eaa233`…`d6e4136`, app tests 44 suites / 373 green, typecheck clean):**
- Task 6: ad-measurement consent, sign-in, e-mail, code and Face ID offer in the new look. The consent text and its two
  equal buttons are unchanged and stay stacked (same size at every text size); the consent bullets and the „Nur
  einmal“ chip of the canvas were not built (consent copy stays as approved). Six code boxes, the current one outlined.
- Task 7: paywall header with the sticker and four benefits; **the two order buttons and every legal sentence are
  unchanged**; the 7-row feature list is hidden on the paywall only (the Abo screen keeps it); plan card in glass.
- Task 8: notification step with two example notifications (in-app illustration only, the real push stays generic),
  optional SMS step („Ohne SMS weiter“ stays above the form, device test §82), welcome screen with the real logo and
  the three next steps. One sign-up sequence for all screens: `src/lib/signup-steps.ts` (e-mail 1, paywall 2,
  notifications 3 „von 3“); animations stop at once with „Bewegung reduzieren“.
- Follow-up, not built: „Mail-App öffnen“ on the code step (canvas 2.3).

**Changed German keys of Phases 1–2 for the owner's OK** (English has the same keys): `stepCount` „{step} von
{total}“; highlight words `measureTitleHl` „Werbung“, `codeTitleHl` „Code“, `signUpEmailTitleHl` „E-Mail-Adresse“;
`signInHeadline` „Willkommen zurück“ (+ `signInHeadlineHl` „zurück“); `lockOfferHeadline` „App mit {method}
schützen?“, `lockOfferBody` „Ihre Warnungen und Ihr Aufkleber bleiben privat – auch wenn jemand anderes Ihr Handy in
der Hand hat.“, `lockOfferFine` „Warnungen aus einer Mitteilung öffnen sich trotzdem sofort.“ (the old line about
asking again after N minutes is no longer shown); `paywallTitle` „Schützen Sie Ihr Auto.“ (was „Ihr Schutz für ein
Jahr“, + `paywallTitleHighlight`), `paywallBenefit1`–`4` (canvas 2.1), `paywallIntro` no longer shown;
`alertsSetupTitle`, `alertsSetupStep`, `alertsSetupPushText`, `alertsSetupSmsTitle`, `paySuccessTitle` (no „!“),
`paySuccessText`, `paySuccessLifetimeText` (canvas 2.5–2.7). None of them is a legal text.

**Pay-first plan written (2026-12-20):** `docs/superpowers/plans/2026-12-20-pay-first.md`, 14 tasks (API 1–8 deployable
with the switch off, app 9–13, docs 14); its „Decisions“ section lists where it settles gaps in the spec (e.g. a
provisional account that holds an existing customer's contract is never deleted; the paywall without a session shows
the fixed store prices until the purchase starts). Runs after redesign Task 18.

**Phase 3 built (2026-12-20, `fac8357`…`95222f5`, app tests 47 suites / 431 green, typecheck clean):**
- Task 9: photos in `apps/mobile/assets/images/` (unbranded hero car, owner walking, NFC tap, sticker apply, envelope);
  `scripts/landing-decals.ts` renders the real 80 × 80 stock sticker (QR + NFC, sample code `BEISPIEL`) to
  `sticker-80x80.png`, `sample-decal.png` (paywall) and the website's `sticker-nfc.svg` (same viewBox).
- Task 10: three photo welcome slides (`PhotoHero`: cover photo + fade to navy), „Mein Auto schützen“ → `/registrieren`,
  demo on every slide; funnel counts `welcome_1`–`welcome_3` (4 and 5 stop). Short screens and large text: the photo
  shrinks or hides, text never runs under the header, every button stays reachable.
- Task 11: animated intro (~2.5 s: shield, QR squares, sweep, NFC rings, „ParkShield“ + „Ihr Auto ist erreichbar.“);
  only on a plain cold start, never after a notification tap, a link or with the app lock on; a tap skips it; Reduce
  Motion skips it. It only appears in preview/TestFlight builds (a development client launches with a URL).
- Task 12: Start with the car photo (the owner's own photo stays in memory only, never in the image disk cache), one
  status card (open alert › „Bin gleich zurück“ › next set-up step › „Alles ruhig“), two tiles. The sticker line only
  says „QR + NFC-Aufkleber aktiv“ for a tested NFC stock sticker, „QR-Aufkleber aktiv“ for a tested QR-only one.
- Task 13: Start without a plan: dimmed photo, the real sticker with „MUSTER“, the price from the paywall's source
  („19,99 € pro Jahr, inkl. 19 % MwSt.“), „inkl. Aufkleber mit Versand“, one „Jetzt schützen“ button, „Demo ansehen“.
**More changed German keys for the owner's OK:** `ob1–3Title`, `ob1–3Text`, `ob1–3Eyebrow`, `ob1–3Hl`, `obStart`
„Mein Auto schützen“, `obHaveAccountWelcome`; `introTagline` „Ihr Auto ist erreichbar.“; `startQuietTitle`,
`startQuietSub`, `startStickerActive` „QR + NFC-Aufkleber aktiv“, `startQrActive` „QR-Aufkleber aktiv“,
`startTileTest`; `homeNoPlanTitle`, `homeNoPlanText`, `homeNoPlanHighlight`, `homeNoPlanChip` „Nicht geschützt“,
`homeNoPlanPriceSub` „inkl. Aufkleber mit Versand“.

**Phase 4 built (2026-12-20, `cb6d874`…`433f2a9`, app tests 48 suites / 483 green, typecheck clean):**
- Task 14: car set-up in three steps (`src/lib/car-setup.ts`: car `/fahrzeug/neu` → sticker → test). The sticker step
  opens the order confirmation by itself only for the free welcome print (owner decision 2026-11-29); an owner who
  already has a car (e.g. a re-subscriber) goes to Fahrzeuge instead of the create form; a partner-decal claim skips our
  sticker order. New test screen with „QR testen“ / „NFC testen“: both wait for the same real test scan (no NFC code in
  the app; NFC is offered only for chip stickers); while open it re-reads the car every 4 s (only while focused, no
  overlapping reads, stops on success/end/close). Start's „Aufkleber testen“ opens the test directly
  (`/fahrzeug/[id]?test=1`).
- Task 15: alert screen with a type tile instead of a photo, the finder's photo as a thumbnail that opens large (memory
  cache only; the large view closes when the app goes to the background and never shows while the app lock is on),
  „Ich komme“ first and largest; Warnungen with „Offen · N“ / „Alle“, „Heute“ / „Früher“, „Ältere laden“ (only on tap)
  and the fold „Zustellungen und Meldungen (90 Tage)“; row and detail both say „Offen“; chat and „Bin gleich zurück“
  in the new look.
- Task 16: Fahrzeuge cards, the vehicle page with the real sticker and honest QR/NFC chips (one rule for Start,
  Fahrzeuge and the vehicle: NFC only with a chip serial, „aktiv“ only after a successful test), one test screen, „Code
  sperren“ as a sheet with the four approved facts plus „Sperren ist kostenlos und gilt sofort.“ (true for every case),
  print/share moved to „Drucken & bestellen“ („PDF teilen oder sichern“), the demo vehicle (canvas 7.2). Removed: the
  unreachable QR success screen, `CarPicture`.
- **For the lawyer/owner:** during an NFC change-over, „Code sperren“ also blocks the code of the new sticker still in
  the post; no fact says so yet (older behaviour).
**More changed keys for the owner's OK:** set-up and test keys (full list in the task reports under
`.superpowers/sdd/…/task-14-report.md`, local), `alertsFilterAll` „Alle“, `alertsLoadOlder` „Ältere laden“,
`alertsHistory`, `chatPrivacy` „ParkShield zeigt dem Finder weder Ihre Nummer noch Ihren Namen oder Ihr Kennzeichen.“,
`brbHint`, `brbButtonHint`, `revokeFactFree`, `newCodeFreeInfo`, `printPdf`.

**Phase 5 built (2026-12-20, `66b0996`…`cd870c1`, app tests 48 suites / 489 green, typecheck clean):**
- Task 17: Konto grouped „Konto · Tarif · Einstellungen · Ihre Daten · Hilfe“; Abo, Benachrichtigungen, Ihre Angaben,
  Datenschutz-Einstellungen (ad-measurement card with „Wahl ändern“ → `/messung`), Hilfe and Kündigen in the new look;
  the withdrawal and cancel flows keep their behaviour and approved texts. Unused drawings (`art.tsx`) and 21 unused
  i18n keys removed. **The account-deletion path is now „Konto → Ihre Daten → Datenschutz-Einstellungen → Konto
  löschen“**: the Google Play deletion article (`apps/web/lib/help-articles.ts`) and `docs/store-listing.md` were
  updated — **the website change needs a server deploy before the 1.7.0 store submission.**
- Task 18: native splash navy `#070c18` with the real shield (150 pt, the intro's first frame), `userInterfaceStyle:
  'dark'`, version stays 1.7.0. New dependency `expo-splash-screen` (~58.0.14): a native change, so only a new build
  carries it (TestFlight 1.7.0 (20) does not).
- **For the lawyer:** the cancel screen (§ 312k) now shows a card „Ihr Schutz läuft bis …“ / „Danach wird nichts mehr
  abgebucht.“ (only for an ordinary cancellation at the next possible date, where it is certain) and puts „Abo
  behalten“ above the red „Jetzt kündigen“ (canvas 6.7; same size); the website `/kuendigen` stays one button.
- **For the owner (wording):** „Mitteilungen an, mit eigenem ParkShield-Ton.“; „Server in Deutschland. Keine Werbung in
  der App.“ next to „Werbemessung (Google)“.
**All 18 redesign tasks are built.** Next: one whole-branch review and its fixes, then pay before e-mail
(`docs/superpowers/plans/2026-12-20-pay-first.md`), then the screen test on several simulator sizes, then the 1.7.0
TestFlight / Play internal build.

**Whole-branch review and fix wave (2026-12-20, `d7a4183`…`8eee88d`, app tests 49 suites / 514 green):** one Critical and
four Important findings fixed: welcome slide 3 again says „kein Tracking ohne Ihre Einwilligung“ (the approved wording
of the ad-measurement change); the „Code sperren“ and „Bin gleich zurück“ sheets close when the app goes to the
background and never show above the app lock; **the cancel screen is back to its approved § 312k layout and wording**
(the design's extra card and „Abo behalten“ are a proposal for the lawyer, not built); the Konto chip uses plan wording
(„Aktiv · verlängert sich am …“, „Aktiv bis …“, „Aktiv · Lifetime“), never „Geschützt“; Start shows „Alles ruhig“ only
when it really knows. Also: one meaning of „offen“ everywhere, English screens use English quotes, the intro is one
accessibility layer and keeps its logo, the help article names both the 1.6.0 and the 1.7.0 path (so the web deploy can
go out before the store release).
**All changed, new and removed app texts, the lawyer list and the owner's wording list:**
[`docs/redesign-2027-copy-changes.md`](redesign-2027-copy-changes.md) — the owner confirms it before the production build.
Known, left for the release screen test: with only the optional SMS step hidden, Start shows no status card (only the
chip).

## 87. Pay first, e-mail right after (2026-12-20, behind `signup.pay_first`, app 1.7.0)

Owner decision 2026-12-19, design `docs/superpowers/specs/2026-12-20-pay-first-design.md` (all five §12 recommendations
accepted), plan `docs/superpowers/plans/2026-12-20-pay-first.md`. Built subagent-driven (one implementer and one
independent reviewer per task). **Kill switch `signup.pay_first` defaults to off**: while off, nothing changes for anyone.

**Phase A — API, built (2026-12-20, `e189952`…`23d29a0`, API suite 79 files / 951 green, `db:check` ok):**
- Task 1: migration `20261220000000_provisional_accounts` (nullable `users.email`, `provisional_at`, `merged_into`,
  `subscriptions.store_held_by`); `run_retention()` deletes unpaid provisional accounts after 24 h / 7 days, never one
  with any contract row or one that holds another account's store contract; unverified e-mail sign-ups still after 24 h.
- Task 2: provisional sessions reach only nine allowlisted routes; everything else answers 403 `account_not_secured`
  (never 401); the chat socket refuses them; the sweep test is generated from the real route registry.
- Task 3: `signup.pay_first`, `POST /v1/account/provisional` (per-IP and global limits before any write; stores no
  e-mail, name or device id), `GET /v1/app/signup-mode` (`{ payFirst, couponsEnabled }`), `secure` in
  `/v1/me/profile` (`none` / `required` / `move_purchase`, additive), new funnel steps with ops labels. The test
  server's Caddyfile lets `/v1/account/*` through without basic auth.
- Task 4: the contract confirmation waits for a verified e-mail and goes out exactly once (rendered first, then a short
  row-locked check → send → insert); `store/sync` from a provisional session no longer fails.
- Task 5: `/v1/account/secure/request` (always `202`, no enumeration) and `/verify`: E1 new address, E2 replaces an empty
  old account, E3 joins an account with history (new session for it, provisional sessions revoked, consents and coupon
  reservations move); code tries counted atomically, at most 25 checks per address per hour shared with the sign-in;
  `account.secured` handler sends the confirmation once. Migration `20261220000100_account_merge` (index on
  `merged_into`, consents may follow only a provisional account's merge).
- Task 6: store sync never ends or moves a verified customer's contract for a provisional id (`store_held_by`);
  renewals update the held contract; signing in again takes it back; provisional → provisional and merged → joined
  account are re-owned with the same contract number. **Accepted risk:** a stale queued sync of the real owner landing
  seconds before the provisional account's first sync can end the contract for those seconds (no mail; an active „Bin
  gleich zurück“ status is wiped; the next sync revives the contract).
- Task 7: ops dashboard „bezahlt, Konto nicht gesichert“ and `/kunden/ungesichert` (contract number, store, date — no
  personal data; permission `customer.read_masked`, audited); ops views show „–“ for a missing e-mail.
- Task 8: worker deletes the RevenueCat customer of a deleted provisional account that never kept an entitlement
  (re-checks first; retries every failure; RevenueCat's v1 read creates a transient customer that the delete removes).
**Before switching it on (release):** the RevenueCat project must transfer purchases to the new App User ID; the API
part deploys together (Tasks 1–8) with the switch off; lawyer questions in `LEGAL_REVIEW.md` (Task 14).

**Phase B — app, built (2026-12-20, `f90e314`…`de36570`, nothing deployed, version stays 1.7.0):**
- Task 9: plumbing: the session has a kind (`full` / `provisional`, `ps.sessionKind`, old sessions read as `full`),
  `GET /v1/app/signup-mode` is read at start, a 403 `account_not_secured` keeps the session and routes to „Konto
  sichern“, RevenueCat is not logged in at start for a provisional session.
- Task 10: screen `app/konto-sichern.tsx`: e-mail + 6-digit code, no way out (no back arrow, ✕, „Später“, demo,
  sign-out, gesture or Android back button), store check series after the purchase, `owned_elsewhere` shows the
  other-account message with „Anmelden“, the E3 result opens the joined account.
- Task 11: the gate (`gateTarget()`): `required` (server or device flag `ps.mustSecure`, counted only for a
  provisional session) wins over demo, deep links and every screen; `/tarif` is public only while pay first is on
  (switch and store billing) or for a provisional session; a provisional account without a contract follows the
  session-less rules, so a cold start takes it to `/anmelden` (it is past the welcome slides), and only a visit to
  `/konto-sichern` sends it to `/tarif`.
- Task 12: checkout without an account: a provisional account is created only on a pay tap, a coupon check or a
  restore tap; the paywall without a session shows the fixed store prices (RevenueCat is not configured yet) and
  always the Lifetime button; `owned_elsewhere` shows `storeErrOtherAccount` + „Anmelden“.
- Task 13: entry points: with the switch on and store billing, the last welcome slide opens the paywall first with
  the link „Schon Kunde oder Gratiszugang? Anmelden“ (`paywallSignIn`) and step bar „Schritt 1 von 3“; with the switch off,
  or without store billing (Expo Go), the order is e-mail first as today; after a sign-in under the open paywall the
  coupon is checked again for the signed-in account.

**Decisions of the plan (beyond the spec):** (1) a store purchase is re-owned from any provisional account (same
contract number, consent link, confirmation state); a verified customer's contract is only held (`store_held_by`).
(2) Retention keeps a provisional account that holds another account's contract. (3) The spec's „delete 90 days
after a paid unverified contract ended“ is **not built** (owner Q5: keep; lawyer Q1). (4) The paywall without a
session cannot read store prices: fixed prices from `@parkshield/shared`. (5) `signup-mode` also returns
`couponsEnabled` (the coupon field needs it without a session). (6) The confirmation of a merged provisional
contract goes to the account it was merged into. (7) `ps.mustSecure` counts only for a provisional session and is
cleared by `owned_elsewhere`. (8) The RevenueCat customer is deleted only for deleted provisional accounts that
never kept an entitlement. (9) A 401 signs out only when the failing request used the current token. (10)
`konto-sichern` is not public. (11) The automatic `move_purchase` retry on each start uses `syncPurchases()` (no
Apple ID prompt). Step numbers: paywall 1, „Konto sichern“ 2, notifications 3 (one 3-step sequence).

**New keys for the owner's OK before the production build:** ten app texts (`signUpNextSecure`, `secureTitle`,
`secureTitleHighlight`, `secureIntro`, `secureSubmit`, `secureEmailUnavailable`, `securePendingBack`,
`movePurchaseBanner`, `paywallSignIn`, `couponSessionChanged`), the e-mail `secure_account_code` and 18 ops texts, all
with German and English wording in [`docs/pay-first-copy-changes.md`](pay-first-copy-changes.md). The lawyer questions
are `LEGAL_REVIEW.md` §24; the App Review text is in `docs/store-listing.md` („Notes addition for version 1.7.0“).

**Release order:** (1) deploy the API part to production with `signup.pay_first` off (zero change for existing users;
migrations `20261220000000`, `…0100`, `…0200` and `…0300` apply) → (2) build 1.7.0 for the stores → (3) sandbox run on the **test
server** with the switch on there only, spec §11 manual steps 1–7 (fresh sandbox Apple ID, Lifetime and coupon,
Android reinstall + restore, an existing paying test customer on a fresh install, E2 and E3, Play „slow test card“,
App Review login) → (4) the lawyer's answers to `LEGAL_REVIEW.md` §24 Q1–Q3 → (5) switch on in production (ops
Einstellungen, audited) → (6) compare the funnel for 14 days against the previous 14 days (ops dashboard, new steps
`secure_*`, „Bezahlt, Konto nicht gesichert“).

**Open items:**
- Lawyer Q1: customers who paid and never verify (above all Lifetime); the not-built 90-day deletion.
- RevenueCat customer deletion on normal account deletion (today only for deleted provisional accounts; changing it
  would change existing behaviour).
- The App Review account must not hold a live contract when 1.7.0 is submitted, and the review address shares one
  budget of 5 code requests per hour between sign-in and „Konto sichern“.
- Proposal, not built: the recovery sign-in screen (`/anmelden` after „Anmelden“ on „Konto sichern“) has the e-mail
  address filled in but no explaining line; a new key needs the owner's OK (`docs/pay-first-copy-changes.md`).

**Accepted risks and checks before the release:**
- Short gap (Task 6): a stale queued `store.sync` of an existing account A landing seconds before the provisional
  account P's first sync can expire A's row briefly (an active „Bin gleich zurück“ is wiped by the trigger, the
  sticker is inactive for seconds, no mail). Accepted as rare.
- A store hold (`store_held_by`) is never released when the held contract ends for good, so P is kept forever
  (follows the owner's „keep“; lawyer Q1).
- RevenueCat project setting must be „Transfer to new App User ID“; otherwise P gets `pending`, not
  `owned_elsewhere`. Sandbox check: no event except TRANSFER names A after the move.
- Test server Caddyfile: `/v1/account/*` is in the `@scanner_api` matcher (no basic auth); the production Caddyfile
  has no basic auth and needs no change.
- Device check before the release: Android predictive back on `/konto-sichern`.
- A coupon checked for the provisional account keeps its reservation until it expires; after „Schon Kunde?
  Anmelden“ the coupon is checked again for the signed-in account, so a nearly exhausted code can answer
  `promo_exhausted` / `promo_unavailable` there (shown, never a silent tap).
- A deep-link cold start where only the server says `required` can show the paywall for up to 5 s before „Konto
  sichern“.

**After the final review (2026-12-20, `7210e13`, `4be60d1`, `212a5d0`; switch off still changes nothing):**
- F1: only a paywall that opened without a full session logs RevenueCat in before reading the packages and keeps the
  pay button enabled on a store error; with a full session at opening it reads them at once and disables the button
  with „storeUnavailable“, as before pay first.
- F2: a coupon dropped because the signed-in account could not be read shows `promo_unavailable` (existing text), no
  longer `couponSessionChanged`.
- F3: the paywall never logs RevenueCat in for an account the server still calls provisional (rule A1).
- F4: leaving the sign-in on purpose („Neues Konto“, demo) also clears `restoreAfterSignIn`.
- F5: ops „Bezahlt, Konto nicht gesichert“ (count and list) leaves out provisional accounts merged into an existing one.
- F6: `secure: 'move_purchase'` only while the merged contract can still be re-owned (live or paused).
- F7: a store row created after an E3 merge still links the immediate-start consent (now on the joined account).
- F8: migration `20261220000300_merged_into_cascade`: deleting an account also deletes the provisional accounts merged
  into it, with their contracts, in the same statement (worker deletion and retention fallback); as before, no
  RevenueCat deletion for them (see the open item above).
- F9: migration `20261220000200_subscriptions_store_held_by_idx` (partial index for the store sync's lookup).
- F10: E2 never replaces an account with an immediate-start consent of the last 7 days (a store purchase on its way).
- F11: `POST /v1/account/secure/request` also counts against `magic_link.ip` (one per-network budget with the sign-in).
- Docs: the gate line of Task 11 corrected; `LEGAL_REVIEW.md` §24 says that consent records follow an E3 merge and
  that a deletion takes the merged account along.

**Open items for the owner (not built):**
1. E3 needs no contract on the provisional account, and the `secure_account_code` mail says „Sie haben ParkShield
   gekauft“; a phished code gives a session for the existing account (as strong as the sign-in code, but misleading
   wording). Options: require a contract or a held row for E3 (would block the Ask-to-Buy pending path) or a neutral
   line in the mail (owner + lawyer).
2. The store hold protects an existing customer only against a provisional target; once the held purchase reaches
   another *verified* account (restore, or RevenueCat's login transfer) the 2026-11-24 rule ends the customer's
   contract. Decide whether to treat that like a transfer with an explicit decision.
3. With pay first on, a returning onboarded visitor without a session lands on `/anmelden`, whose „Neues Konto“ starts
   e-mail first; consider sending it to `/tarif` while pay first is on, so the 14-day comparison measures what is
   intended.
4. Accepted small differences with the switch off: the e-mail code step shows „zu viele Versuche“ on 429 and the
   wrong-code text correctly; the gate asks `/v1/app/signup-mode` on every signed-out start; „Mein Auto schützen“ on
   the welcome screen waits up to 4 s (busy state) for the switch.

## 88. Simulator screen test of app 1.7.0 (2026-12-20)

Hands-on test in Expo Go against the local API (switch `signup.pay_first` off): iPhone 17 Pro (iOS 26.3, 402×874 pt),
Android Pixel 9 emulator (411×923 dp) and the same emulator scaled to 360×640 dp (close to iPhone SE). The iPhone SE
and 17 Pro Max simulators were not used: the simulator tool needs the owner's per-device access, which was not granted
during the session.

**End to end, all working:** welcome slides → e-mail sign-up (code from the dev inbox) → device-code offer → paywall →
Stripe test payment → notifications step → SMS step skipped → success → car („Spitzname“, „Kennzeichen“) → free sticker
order → „QR testen“ with a real scan on `/s/<code>` → live „Test erfolgreich“ → Start → alert screen → chat both ways
(„Gelesen“) → Warnungen, Fahrzeuge, Konto tabs. Android sign-in, paywall, payment, car and Start too.

**Fixed (each re-checked on the device):** `f2f8534` D1 welcome slide 3 photo ended in a hard edge (stale SVG "100%"
height); D2 scroll screens were cut off ~34 pt above the iPhone home indicator; D3 empty block in the plan card after the
consent tick (this reverses the 2026-11-25 QA choice: content below the card now moves by one line when the box is
ticked/unticked); D4 iPhone keyboard covered the focused field; D6 Konto avatar showed „·“ for accounts without a name
(now a person icon); D7 Start hero too tall on small phones; D8 status pill overflowed its card at 360 dp (all `Chip`s
now wrap); D9 welcome header unreadable over busy photos on small screens. `1fb7491`…`f9083a0` D10 Android keyboard
covered the focused field: `Screen` now adds a measured margin and scrolls the focused input above the keyboard; the
window/screen coordinate offset (`measureInWindow` vs the keyboard's `screenY`, 54 dp in Expo Go) is calibrated while the
keyboard is closed. Round 3 (`9cac033`) crashed on focus and was fixed in `210c0ae` before anything was built.
Independent review of `d3ad445..f9083a0`: no critical finding, "ship with fixes" = the device checks below.

**Must be checked on the 1.7.0 store builds before production** (store builds run with React Native's edge-to-edge flag
on, Expo Go with it off — a different code path):
1. Android (Play internal testing): Konto → Benachrichtigungen → „Handynummer“, the sign-in e-mail field, moving focus
   from field to field, and the same at a small display size — the focused field must sit above the keyboard.
2. Android: Start at a small display size — the „Nächster Schritt“ card should start above the tab bar.
3. Android: the chat composer (`app/chat/[id].tsx` uses `KeyboardAvoidingView behavior={undefined}` on Android) and the
   Warnungen report-note field — in Expo Go the chat input stayed visible, on edge-to-edge builds it may not
   (pre-existing, not changed in 1.7.0).
4. iPhone small screen (SE) and large (Pro Max): welcome slides, paywall, Start, Konto.

**Not app defects (Expo Go only):** push and store billing are unavailable; on Android the Stripe return opened another
cached Expo Go experience (production builds return through `parkshield://zurueck`).

**Open for the owner:** the sticker hero photos show the 80×80 NFC sticker („FAHRER KONTAKTIEREN“, QR + NFC), but the
preview „So wird Ihr Aufkleber gedruckt“ on the order step shows the personalised QR-only print („Kontaktieren Sie
mich“). Decide which product a new customer gets and align the picture or the preview.

**Deploy and builds (2026-12-20, owner „نعم قم بذلك“):** test server deployed `138095b` (migrations up to
`20261220000300`, `GET /v1/app/signup-mode` → `{"payFirst":false,"couponsEnabled":true}`, no errors in the API/worker
logs). EAS builds from `138095b`, channel `preview`, test server: iOS **1.7.0 (21)** EAS `170dc32f`, profile
`testflight`, auto-submit scheduled (submission `841b8fa6`); Android **1.7.0 (21)** EAS `ac9c3728`, profile
`play-internal` (AAB), for the owner to upload to Play internal testing by hand. The checks in the list above are done
on these two builds before any production build.

Deferred minors from the review: the frame mock in `ui.test.tsx` should depend on `this`; tests for unmount with the
keyboard open, mounting while it is open and two stacked Screens; a Screen mounted while the keyboard is already up
scrolls only after the keyboard closed once; hidden Screens still poll every 300 ms; ~34 pt extra over-scroll on iOS
while the keyboard is up.

### 88a. Owner's TestFlight 1.7.0 (21) findings and fixes (2026-12-20 evening)

The owner tested build 21 on his iPhone against the test server. What the API log showed and what was done:

| Finding | Cause (evidence) | Fix |
| --- | --- | --- |
| A demo alert „did not send“ | `POST /v1/scan/DEMO/alerts` 409 `demo_push_failed` after 10.5 s: the server's push to Google hit a connect timeout once (a fetch from the container takes 0.4 s; the error was swallowed without a log) | `DemoService.createAlert` tries the push once more unless the token is gone, and logs the FCM error code (never the token) as `demo push failed`; tests in `demo.test.ts` |
| Demo „Aufkleber testen“ does nothing (the „Scan-Seite auf diesem Gerät öffnen“ button works) | the demo button only opened the test window; a second tap looked dead | in the demo the button opens the scanner page itself, every time (`sticker-test.tsx`), as the demo design of 2026-12-18 says |
| After „Demo beenden“ the sign-up code could not be sent | no request reached the API. Reproduced in the simulator: „Demo beenden“ without an account landed on the sign-in („Willkommen zurück“), not the sign-up, because ending the demo re-ran the root gate before the replace landed | `leaveDemo` sets a short exit hold (`demoExitPending`, at most 2 s) that the gate respects; tests in `demo-mode.test.tsx`. The code request itself worked in every simulator run, so the owner's exact „couldn't“ stays unexplained: ask what the screen showed if it happens again |
| (found in the log) every sign-out answered 414 | `DELETE /v1/app/devices/:token`: real FCM tokens (~160 characters) exceed Fastify's default `maxParamLength` of 100, so a signed-out phone stayed registered (the app also deletes the token on the phone) | `maxParamLength: 4200` in `core/http.ts` (registration accepts 4096); test in `app.test.ts` |
| No photo option in the demo | by design: the demo scanner page sends `photos: false` (demo alerts live only in Valkey). Real scans offer photos on the test server (`ALERT_PHOTOS_ENABLED=true`); production keeps them off until the launch checklist (§4a of `docs/status.md`) | none; owner decision if the demo should show it |
| Paywall „still like the old one“ | owner decision 2026-12-19: today's two buttons stay, new look only; the canvas radio cards were not built | none; owner decision |
| E-mail still before payment | pay first is built but off (`signup.pay_first`) | none; switch it on on the test server for the sandbox run on the owner's word |

| „Code senden“ stays grey (owner's screenshot, sign-in) | the iOS keyboard added a space after a word suggestion („name 97@…“); the address no longer matched the check, and the screen said nothing | every e-mail field (`Field` with the e-mail keyboard: sign-in, sign-up, „Konto sichern“, e-mail change, help, cancel, withdraw) drops whitespace while typing (`emailInput` in `lib/text.ts`); test `email-field.test.tsx` |
| Badge „1“ on Warnungen, but „Offen · 0“ (owner's own older account) | the server's badge (`unseenCount`) counted an unopened but **expired** test alert of 3 Dec; the app's „Offen“ list leaves expired alerts out | `unseenCount` skips `expired` as well as `blocked` (tab badge, icon badge, push badge); test in `escalation.test.ts`. Server only; production gets it with the next release |

Seen in the simulator, to watch on the phone: twice, right after pasting through the iOS edit menu, the first tap on
„Code senden“ only closed the keyboard; the second tap sent. A guard that ended the demo whenever the sign-in or sign-up
opened was tried and reverted (it ended a demo started from the sign-in at once).

**Shipped (2026-12-20 evening):** test server deployed `b8c7465` (API: demo push retry, `maxParamLength`). The app part is
the EAS Update on `preview`, runtime 1.7.0 (iOS group `f1a00d93`, Android group `1556d4b7`): builds 21 take it on the
second start. Build 20 (same runtime, pre-redesign) gets it too; the redesign added no native module (only the
`expo-splash-screen` config plugin), so it runs there as well. Open owner decisions: switch pay first on on the test
server for the sandbox run; build the canvas paywall or keep today's; photos in the demo.

### 88b. Paywall rebuilt as the canvas design (2026-12-20 evening)

The owner reversed the 2026-12-19 decision after his TestFlight test: the paywall `/tarif` now follows the canvas
(approved mockup `docs/design/app-redesign-2027/paywall-2026-12-20.png` + `.html`; **the lawyer approved it**, relayed
by the owner). What changed (`components/subscription.tsx` `CheckoutForm`, `app/tarif.tsx`, `components/coupon-field.tsx`,
`components/form.tsx` `Check`, `lib/text.ts` `firstSentence`):

- Two radio plan cards (`plan-year` default, `plan-lifetime` where the Lifetime button used to be) and **one** pay
  button (`pay`) for the chosen plan, two lines „Zahlungspflichtig bestellen“ + price; its accessibility label is
  the full old label (`payButton` / `lifetimePayButton` / `couponIosBuy`). Blue for yearly, yellow for Lifetime.
  `disabled`/`busy` are the old rules per term; the cards are disabled while a purchase runs.
- Always visible above the button (§ 312j BGB, PAngV § 6): the VAT line (`landing.priceInclVat` for yearly, new
  `lifetimePriceInclVat`), the term/renewal line (yearly) or `lifetimeNoRenew` (Lifetime), and with a store year
  coupon the „… danach {price} / Jahr“ line.
- Folded, word for word: the immediate-start consent shows its first sentence + „Mehr lesen“ (the box's
  accessibility label is the full text; the link never ticks the box); „Vertrag, Verlängerung und Widerruf“ opens a
  bottom sheet with the renewal rule, the sticker value and notice, the withdrawal notice + link and the terms text.
- Under the button: the lock line, „Gutscheincode · AGB · Datenschutz“ (the code field opens in place), „Käufe
  wiederherstellen“ (store); the demo link moved under the form. `LifetimeOffer` and `PlanHeader` were removed.
- Docs updated: `docs/store-listing.md` (App Review notes), `docs/test-guide.md` §12b, `docs/runbooks/store-coupons.md`.

Checked in the iPhone 17 Pro simulator (Expo Go, Stripe path): cards, VAT and facts per plan, „Mehr lesen“, the sheet.
Not checked: the store path on a TestFlight/Play build (store prices, coupon lines, the iOS code step).

### 88c. Owner's screen recordings of 1.7.0 (21) (2026-12-20, late evening)

The owner recorded two journeys on his iPhone (existing account, new account). Two reviewers went through 311 frames
(70 findings, many duplicates); the real defects were fixed (`fix(app)` commit after `7c73f83`):

1. Demo coach text invisible on the device (opacity fade from 0 on the native driver stayed at 0): text now always
   opaque, a short JS-driven slide only; same rule in the notification preview and the sticker-test result card.
2. Leaving the demo kept the demo's pushed screens in the stack; after sign-in they loaded the demo vehicle from the
   real API („Etwas ist schiefgelaufen“ under the paywall). `clearDemoStack` (`dismissAll`) runs before every exit.
3. `/erfolg` showed the first-car set-up to an account that already has a car: now „Ihr Schutz ist aktiv“ → Start.
4. Lifetime buyers no longer read „Abo“ in UI texts (paywall lock line with Lifetime selected, Konto row and plan
   page „Tarif & Rechnungen“, store withdraw/receipts lines, Fahrzeuge sticker card). Lawyer: `stickerNotice` and
   `printPersonalNotice` still say „Widerruf des Abos“; `storeWithdrawTextLifetime` is the old withdrawal line with
   „Dieses Abo“ → „Diesen Tarif“ (TODO LEGAL REVIEW).
5. A navy strip behind the status bar on the four tabs and the notification set-up (content no longer runs under the
   clock / Dynamic Island); not in the demo.
6. Navigation theme background navy (no white corners while screens slide). The native window colour needs a build
   (`expo-system-ui` + `backgroundColor`, version bump) — not done.
7. „MUSTER“ stamp on one line. 8. „inklusiven“ grammar in three portal texts. 9. After „Zahlung erhalten“ the paywall
   no longer flashes back (new `paid` state; pay-first and restore unchanged).

Not defects (explained to the owner): the old paywall on the first start after an update (expo-updates applies it on
the next cold start); Lifetime moving between test accounts without an Apple sheet (one sandbox Apple ID owns one
Lifetime; RevenueCat transferred it 17:01 → 19:41 → 19:52 UTC, the old account had only an expired row); the iOS
notification prompt on the paywall (it followed „Später“ → „Sollen wir Sie erinnern?“ → „Ja, erinnern“); „In ca.
30 Min“ keeps an alert open (by design). Still open for the owner: the print preview shows the personalised QR-only
design while the photos show the NFC stock sticker (§88); „DRINGLICH“ on every alert push.

**Same evening, owner's screenshot:** an account with a live plan landed on the paywall, which only said „Sie haben
bereits ein aktives ParkShield-Abo“ (and „Abo“ even for Lifetime) — „Demo beenden“ and a sign-in through the sign-up
open `/tarif` for every account. `/tarif` now goes straight to Start when its first subscription read finds a live,
non-complimentary plan (test `paywall-later.test.tsx`). Open owner decision: `fulfillment.mode` = `from_stock` (NFC +
QR stock sticker, owner's choice 2026-12-20) on the test server only or on production too — production has 1182
stock codes `in_stock`; from then on orders ship only after packing in ops.

**Same evening, owner's screenshot of „Aufkleber testen“:** after „QR testen“ the waiting card („Scan-Seite auf diesem
Gerät öffnen“) and the start button showed together; a second „QR testen“ only reopened the same window and looked
dead. While the window is open the start buttons (QR, NFC, demo) are hidden; they come back when it ends
(`sticker-test.tsx`, tests in `sticker-test.test.tsx`).

**Owner request the same evening:** in the read-only demo „Abmelden“ (Konto) stays visible but is disabled (dimmed,
`accessibilityState.disabled`); before, it ended the demo and jumped to the welcome slides. Tests in
`account-signin.test.tsx`.

**Owner's car-photo test the same evening:** picking a photo saved it at once, so ✕ seemed to save, and the photo
came out cropped. Now a picked photo is a preview with „Speichern“ (✕ discards it, „Foto entfernen“ only for a saved
photo); the picker keeps the whole photo (`allowsEditing: false`, iOS had cropped it square); the photo screen, Start
and the Fahrzeuge card show the owner's photo whole (`PhotoHero fit="contain"` over a blurred copy). Tests in
`vehicle-photo.test.tsx`, `photo-hero.test.tsx`. Not checked on a device.

**Owner's screenshot right after (light photo on Start):** the blurred fill of a light photo made a white band behind
the header, „Hallo“ was unreadable. `PhotoHero fit="contain"` now lays a navy veil (`c.bg`, 60 %) over the blurred
copy and places the whole photo below the top scrim, so the header always stands on the dark veil. The Start bell
shows the number of open alerts (yellow badge, `useAlerts().open`, „99+“ above 99) and follows the alerts store
live: it changes as soon as an alert is answered or ends and disappears with the last one (tests in
`feed.test.tsx`). Owner's answer on the sticker: the sticker a customer orders in the app comes **from stock** (NFC +
QR stock sticker, `fulfillment.mode = from_stock`). Test server switched the same evening (SQL with an audit row
`settings.update`, version 3; 12 stock codes `in_stock` there). Production stays `on_demand` until the owner says so
(1182 stock codes `in_stock`; from then on every order ships only after packing in ops).

## 89. One code from stock (2026-12-21)

Owner decision (design `docs/superpowers/specs/2026-12-21-one-code-from-stock-design.md`, plan
`docs/superpowers/plans/2026-12-21-one-code-from-stock.md`): in stock mode the QR code a customer gets after
payment and the first car is the code of a real sticker from our in-house NFC stock; ops later writes and locks
that same sticker's chip and ships it. One code per car from the first day, no change-over.

- **Numbers on hand** (owner request the same day): ops → Aufkleber-Lager → „Nummern für neue Fahrzeuge“, from /
  to (e.g. 1 to 1000 = PS-000001 … PS-001000). Setting `stock.assign_range`, `PUT /ops/v1/stickers/assign-range`
  (`tokens.manage`, audited `settings.update`). The page shows how many of them are still free and warns when
  none is left. No numbers chosen, or `fulfillment.mode = on_demand`: a random code as before.
- **API:** `TokensService.assign()` takes the lowest free number of that range (`FOR UPDATE OF t SKIP LOCKED`,
  tag event `stock_registration`) for every vehicle code: registration, free and paid new code, ops override,
  ops reissue, resubscribe. Packing: scanning the order's own sticker (chip locked) only sets `packed`; another
  free sticker keeps today's change-over (for a damaged or lost own sticker). A reserved sticker gets its chip on
  the sticker page; „Beschädigt“ stays for free stock stickers only. `print-options` answers `shipped.sameCode`.
- **Ops:** the order page names the reserved sticker with a link to its chip page; the customer page shows the
  sticker number next to each code.
- **App:** the print confirmation says „denselben Code … zusätzlich mit NFC-Chip“ when `sameCode` (1.6.0 on
  production still shows „neuer Code“ until 1.7.0).
- **Review fixes (same day):** the app shows the sticker number and „NFC aktiv“ only once the sticker went out
  (packed, or shipped and not returned: `stickerSentOut` in `vehicles/sticker-out.ts`), never for the QR code
  printed at home; the order page shows the „take it from the shelf“ hint only for a sticker still on the shelf
  (`ownSticker`); „Beschädigt“ and „Charge verloren“ check and lock the row inside the transaction, so a code a
  sign-up just took cannot be revoked; after „Sperren“ and a new code the open order packs the new reserved
  sticker; the batch print file and export keep reserved stickers (they must exist on paper).
- **Rollout:** test server `9621e14` (2026-12-21). **Production `v1.0.20` = `3fe853b`** (2026-12-21, owner's OK):
  the server part only, applied on top of `v1.0.19` without the unreleased work on `main` (pay first, app
  1.7.0 server parts and their migrations); `main` records it with the merge `6094561` (`-s ours`, main already had
  the same change), so later tags from `main` contain it. Production `fulfillment.mode = from_stock` since then
  (SQL with an audit row). **Open for the owner:** choose the numbers on hand on production's stock page; until
  then new cars get a random code as before. From the switch on, every production order waits for packing in
  ops (nothing goes to a print partner). The 1.6.0 app still shows the old „neuer Code“ line on the print
  confirmation until 1.7.0. Existing cars keep their code.

## 90. Release 1.7.0 to the stores (2026-12-21, owner „نعم، ابدأ“)

- **Before:** CI on `main` was red since the car-photo commit (Semgrep `regex_dos` false positive on the vehicle-id
  check in `apps/mobile/src/lib/vehicle-photo.ts`): suppressed with a reason (`6e7296b`). The owner reported that the
  lawyer confirmed every open point of `LEGAL_REVIEW.md` §23 (no Apple „tracking“, consent text, privacy §4, the
  1.7.0 privacy labels). The Lifetime store withdrawal line went back to the approved text (`2e48b31`, a „Diesen
  Tarif“ variant waits for the lawyer, `LEGAL_REVIEW.md` §25). The owner reports the Android checks of §88 as done.
- **Server:** test server `2e48b31`; extra production backup by hand (restore check ok); **`park-shield.de` runs
  `v1.0.21` (= `2e48b31`)**: migrations `20261220000000`–`…0300` applied, `GET /v1/app/signup-mode` →
  `{"payFirst":false,"couponsEnabled":true}`, `/datenschutz#werbemessung` live, no errors in the logs.
- **Store builds from `2e48b31`** (profile `production`, server `park-shield.de`, channel `production`): iOS
  **1.7.0 (22)** EAS `76fe1ae6`, uploaded with `eas submit --profile testflight` (submission `9c315109`); Android
  **1.7.0 (22)** EAS `d8c15510` (AAB).
- **App Store Connect:** version **1.7.0** created; German „What's New“, the shortened App Review notes and the
  description line „kein Tracking ohne Ihre Einwilligung“ saved (texts in `docs/store-listing.md`); App Privacy
  published with the four 1.7.0 changes; release „Automatically release this version“ (as for 1.6.0).
- **iOS 1.7.0 (22) submitted for App Review 2026-12-21, 02:51** (build 22 picked, never 20/21: those are the
  TestFlight builds against the test server); status „Waiting for Review“, released automatically on approval.
- **Android 1.7.0 (22):** the AAB (73 MB, `~/Downloads/ParkShield-1.7.0-22-production.aab` on the owner's Mac) is too
  big for the browser upload tool; the owner uploads it to Play **production** (Germany) with the release notes from
  `docs/store-listing.md` and sends it for review (managed publishing is off, so it goes live on approval).
- **After both are live (§49):** tag `app-v1.7.0` = `2e48b31`, raise `version` to `1.8.0` on `main`; then the
  Google Ads iOS campaign and the Apple Ads pause (§85 step 7).

## 91. iOS 1.7.0 live, Google Ads iOS campaign built with the owner (2026-12-21)

- **iOS 1.7.0 (22) is live:** App Review approved it 2026-12-21 17:37 and it was released automatically („Ready for
  Distribution“, build 22 = EAS `76fe1ae6`, commit `2e48b31`, profile `production`, API `park-shield.de`). Checked in
  the build logs: `@react-native-firebase/analytics` with `withoutAdIdSupport` (FirebaseAnalyticsCore /
  GoogleAppMeasurementCore, no AdSupport, no AppTrackingTransparency, no `NSUserTrackingUsageDescription`),
  `GoogleService-Info.plist` copied, Info.plist written with `FIREBASE_ANALYTICS_COLLECTION_ENABLED = NO`, the four
  `GOOGLE_ANALYTICS_DEFAULT_ALLOW_*` = NO, IDFV off, ad-network registration YES, `SKAdNetworkItems` =
  `cstr6suwn9.skadnetwork`. The `production` update channel has no update for runtime 1.7.0, so the build runs its own
  JS. App Privacy (published) declares no tracking. Production `v1.0.21` = `2e48b31`: `/datenschutz#werbemessung` live.
- **Why Google Ads saw only the Android app:** the Firebase iOS app had **no App Store ID**. Set to `6838108115` in
  Firebase → Project settings → iOS app `de.parkshield.app` (Team ID was already set). After that the Ads conversion
  wizard lists „ParkShield (iOS)“ from GA4 property `571066423`.
- **Conversion created** in Ads account 673-601-8891 (the fplcopilot Google account; `authuser=2` in the owner's Mac
  Chrome): „parkshield-f4861 – de.parkshield.app (iOS) First open“, source Mobile App (Firebase), category Download,
  **Primary**, count One, 30 days, „Awaiting conversions“. Google Play was added again as a data source in the same
  wizard so the Android conversion „de.parkshield.app (Android) installs …“ (Google Play, Primary, Active) stays as it
  was.
- **Note:** the Android campaign now runs in the other Ads account (205-243-7146, §80 addendum) and the iOS campaign
  is built in 673-601-8891. iOS and Android app campaigns serve different devices and store listings, so they do not
  meet in one auction; if Google ever flags „Unfair advantage“, move one of them.
- **Next (one step at a time with the owner):** app campaign „DE – iOS – Installationen“ (iOS app `6838108115`,
  Germany presence, German, 8 €/day, install volume), assets (videos from the §80 list, iPhone images, 5 headlines /
  5 descriptions), the owner checks and publishes, Apple Ads „DE – Suche – Allgemein“ paused the same day.

## 92. Product reel for app 1.7.0 (Instagram / TikTok, 2026-12-21)

The old product video showed the pre-redesign screens, so a new 9:16 reel (25 s, German, „Sie“, no voice) was cut
from **real 1.7.0 screens**: two iOS simulators (owner iPhone 17 Pro in Expo Go, finder iPhone 15 Pro in Safari)
against the local dev stack. It shows a paid test account, the scanner page (`/s/<code>`, „Fahrzeug versperrt
Ausfahrt“ → „Warnung senden“), the alert screen with „Ich komme“, the finder's page turning to „Der Fahrzeughalter ist
unterwegs“, Start („Geschützt · Alles ruhig“) and Fahrzeuge. Also: the real 80 × 80 stock sticker rendered with
`layoutStockSticker`, the real shield+QR logo and an end card with 19,99 € / Jahr or 29,99 € einmalig (incl. 19 %
MwSt.) and both store badges.

- Files (git-ignored): `.local/reel/ParkShield_Reel_App17_9x16.mp4` (master), `…_upload.mp4` (3 MB), `…_cover.jpg`.
  Sources and scripts in `.local/reel/v17/` (`render.py` scenes/captions, `audio.py`, recordings `scan_rec.mp4` /
  `owner_rec.mp4`, frames in `seg/*Full`). Re-render: `python render.py --still <t>` for checks, then
  `--out video_noaudio.mp4`, `python audio.py`, mux with loudnorm (−14 LUFS).
- Honesty points: the app's default car photo (`hero-car.jpg`) is a Gemini image, so the Start scene carries
  „Auto-Foto: Beispielbild, KI-generiert“; the push banner is drawn in post with the real push text („Neue Warnung zu
  Ihrem Fahrzeug. Tippen Sie für Details.“) because Expo Go has no Firebase; the local Safari address bar
  („localhost“) and the dev-only Start note are covered. Sound: the real `ps_alert.wav` plus a synthesized bed; trending
  music can be added in the TikTok/Instagram app.
- Local test data only: one fake `user_devices` row and `last_test_at` set on the local DB for the reel account.
- **Owner approved draft 1 on 2026-12-21** (with the KI car photo and its label). Optional later: a real car photo (then no label needed).

## 93. Meta Ads: iPhone campaign (2026-12-22, draft, not published)

Owner request: a Meta app install campaign for iOS only, 10 €/day for 5 days. Ad account `1673029924497424`
(portfolio „ParkShield | Fahrer kontaktieren“, business `956294830749600`), owner's Chrome.

- **Meta for Developers app „ParkShield“ created** (owner registered as a developer first and confirmed the password):
  App ID `1877674586763720`, use case „App Ads mit dem Werbeanzeigenmanager“ (no Marketing API, no Facebook Login),
  portfolio „Parkshield“ (business `2264539744103031`, unverified), contact e-mail = the owner's Facebook account
  address. Settings → Allgemeines: privacy URL `https://park-shield.de/datenschutz`, terms `https://park-shield.de/agb`,
  platform **iOS** with bundle `de.parkshield.app` and iPhone Store ID `6838108115`, **„Events in der App automatisch
  erfassen“ off**. Settings → Erweitert: authorised ad account `1673029924497424`. App mode: unpublished (not needed).
- **Why no install campaign:** the app has **no Meta SDK** (owner decision: no Meta SDK in the app) and its
  `SKAdNetworkItems` list only Google's id. Ads Manager refuses the app in an iOS 14+ campaign („can't use Aggregated
  Event Measurement because conversion data is missing … set up the Facebook SDK for iOS“), and a Traffic campaign with
  conversion location „App“ warns that it will not reach iOS 14.5+. Adding Meta's SKAdNetwork ids
  (`v9wttpbfk9.skadnetwork`, `n38lu8286q.skadnetwork`) in a store build might not be enough for AEM; not tried.
- **Owner decision: Traffic campaign instead** (draft): campaign „DE – iPhone – App Store Klicks (5 Tage)“, objective
  Traffic, ad set „DE – iOS – 18+“: conversion location Website, goal **link clicks**, ad set budget **10 €/day** (Meta
  may spend up to 17,50 € on one day, at most 70 € a week), start 2026-12-22, **end 2026-12-27 01:50**, Germany, 18–65+,
  devices **Mobile → iOS → iPhones (all)** (iPads/iPods removed), Advantage+ placements. Ad „iPhone – App Store – v1“:
  page ParkShield, Instagram `parkshield.de`, the existing 1080×1920 Instagram video „Zugeparkt?“ (ParkShield logo),
  primary text „Zugeparkt, Licht an, Fenster offen? Mit dem ParkShield-Aufkleber erreicht man Sie per QR-Code – ohne Ihre
  Telefonnummer, Ihren Namen oder Ihr Kennzeichen zu sehen. Die Nachricht kommt sofort in Ihrer App an.“, headline
  „ParkShield – jetzt für iPhone“, description „19,99 € / Jahr inkl. 19 % MwSt.“, button **Download**, destination
  **`https://park-shield.de/app`** (Meta refuses `apps.apple.com` links outside App Install campaigns: error #1487810).
  No AI images, AI video touch-ups, AI text improvements and „Add details to ad layout“ all **off**; Meta's own
  extensions „App store details“ / „Website highlights“ / „Website summaries“ stay on (no switch offered).
  The earlier draft „New App promotion Campaign“ (App promotion, never published) was deleted.
- **Published 2026-12-22 ~02:05** after the owner verified the ad account's phone number and said „publish“
  („Skip and publish“, no extra AI ads): 1 campaign, 1 ad set, 1 ad; the ad was „Processing“ (Meta review) right
  after. Runs until 2026-12-27 01:50. The Facebook e-mails „Your Facebook video couldn't be displayed“
  (`Auto_Cropped_AR_IG_9_X_16 / 4_X_5 / 2_X_3`) were Meta's failed automatic crops of the Instagram video; the ad
  uses the original 9:16 video.
- **Was blocked by:** Ads Manager error #3858013 „You must have a verified phone number associated with your ad account“ →
  the owner adds and confirms a phone number (button „Add phone number“ in the ad editor), then checks the ad and presses
  „Continue to publish“ himself or gives the go-ahead. If it starts later than 2026-12-22, move the end date so it runs
  5 days. Also open: Meta's „Verify who's behind your ads“ banner (not yet required). Check whether the chosen video
  contains AI-made people; if so tick „Ad includes media created or edited with AI“.
- **Measurement:** Meta reports link clicks only; installs are seen in App Store Connect (App Analytics → sources) and
  the Google Ads iOS conversion. No pixel on `park-shield.de` (privacy policy unchanged).

- **Checked 2026-12-27:** the iPhone campaign is completed (620 link clicks, 73,81 €, 0,12 € per click). The only
  active campaign is a post boosted from Instagram („Instagram post: Zugeparkt? …“, 2026-12-27 02:14 to 2027-01-01
  02:14, 50 € in total, 8,78 € spent, 87 link clicks; placements Instagram Feed, Stories, Reels, Profile feed). The
  owner asked for mobile phones only: **not possible in place**, Ads Manager says „Ad set can only be edited on
  Instagram“ (only the budget can change). It needs a new Ads Manager campaign with „Mobile“ as the device, with the
  boosted one switched off; waiting for the owner. The „Impression device“ breakdown was switched on in the reports
  (data from 2026-12-28), so the desktop share can be read then.

## 94. Christmas campaign on the paywall: automatic 25 % off (2026-12-22, built, tested on a real device, live in production)

**Why:** 117 downloads but no real payment yet (§86). Owner wants a holiday push on the existing paywall until
1 January 2027: a Christmas-looking banner and a 25 % discount applied **without the customer typing a code**.

**Built** (`apps/mobile/src/lib/coupons.ts`, `apps/mobile/src/app/tarif.tsx`, `apps/mobile/src/lib/i18n.ts`,
commit `04a4a8e`): reuses the store-coupon mechanism (§76/§76a/§76b, `docs/runbooks/store-coupons.md`), not a
new discount path.

- `CHRISTMAS_PROMO = { code: 'WEIHNACHT25', pct: 25 }` and `christmasPromoActive(now)`: true from
  2026-12-23T00:00 to 2027-01-01T24:00 (Europe/Berlin), a plain date check (no server read, so it needs no new
  release to start or stop on time once shipped).
- `setDefaultCoupon(code)`: like `setPendingCoupon` (the existing `/app/gutschein/<code>` partner-link
  mechanism) but never overrides a code already pending — a partner link still wins.
- The paywall (`tarif.tsx`), on mount, while store billing is used: `setDefaultCoupon('WEIHNACHT25')` when the
  campaign is active. `CouponField` (unchanged) then checks and reserves it by itself, exactly as it already
  does for a partner link: the customer sees the discounted price appear without opening or typing anything.
  A Christmas banner (`Banner tone="info"`, new i18n key `paywallChristmasBanner`, DE + EN) shows above the
  title while the campaign runs, naming the 25 % and the end date. No new illustration or screen redesign —
  that is the separate app-redesign project (§86); this is scoped to ship in a week without it.
- Tests: `coupons.test.ts` (date window, partner link priority); `tsc`/`eslint` clean; existing paywall/coupon
  tests (`paywall-plans.test.tsx`, `paywall-later.test.tsx`) still green.
- Correction to an earlier note here: `promo.store_enabled` was **already on in production** since 2026-12-11
  (§76b), not off — no kill switch to flip, only the coupon itself was missing.

**Tested end to end on a real device before going live** (2026-12-22): built a one-off `preview`-profile
Android APK (`eas build --profile preview`, since no preview build existed yet at runtime 1.7.0), sideloaded it
on a real Galaxy S25 test phone (had to uninstall the Play Store production build first: different signing
key, `INSTALL_FAILED_UPDATE_INCOMPATIBLE`), signed in with the App Review login (`REVIEW_LOGIN_EMAIL` /
`REVIEW_LOGIN_CODE` on the test server, read via SSH with the owner's one-time explicit permission), reached
the paywall and confirmed the banner and the auto-applied price (Jährlich 19,99 € → 14,99 €, Lifetime
29,99 € → 21,99 €) with a temporary test-server-only coupon whose `valid_from` was moved to "now" and reverted
right after (the committed code itself was never changed for this: only a throwaway local edit, published to
`preview`, then reverted and republished clean). Confirmed EAS Update behaviour: a just-downloaded update
applies only on the **next** app start, not the one that fetched it — expected, not a bug.

**Live in production (2026-12-22, owner's explicit go-ahead in chat)**:

1. **Coupon created directly via SQL** against the production DB (`promo_codes` + a matching `audit_logs` row
   explaining it was done this way, actor = `contact@park-shield.de`), not through the ops UI — ops needs a
   staff passkey this agent cannot hold. `WEIHNACHT25`, 25 %, year + Lifetime, limit 100,000, valid
   2026-12-23 → 2027-01-02. Visible in ops → Gutscheine like any other coupon.
2. **EAS Update published to the `production` channel** (both platforms, runtime 1.7.0 — the first production
   update since channel inception; every version since 1.0.0 had shipped as a full native build instead). No
   new store build or review needed (JS-only, `docs/handover.md` §37).
3. The date gate means nothing changes for anyone until 2026-12-23 00:00 CET; after 2027-01-01 it reverts to
   the normal prices by itself, no further action needed.
4. The website/Stripe fallback path (test environments, resubscribing without the store) is **not** covered —
   that uses Stripe's own promo codes, a different system; out of scope for this week.

**Richer visual design, live in production (2026-12-23, commit pending)**: the owner asked for the same
elements as a Santa-photo mock-up they sent (snowy ribbon banner, a "-25 %" badge, a "Nur bis 01.01." date
pill, the old price struck through) but in the app's own brand colours and icon style, no photorealistic
Santa or red (red already means danger/urgent elsewhere in the app). Built:

- Three new app-only icons (`apps/mobile/src/components/icons.tsx`): `gift`, `calendarEvent`, `snowflake`
  (24 px grid, stroke 2, same style as the rest).
- The Christmas banner (`tarif.tsx`) redone as a bordered card: a gift icon in a yellow tile, "Weihnachtsangebot"
  + the discount line, a blue "Nur bis 1. Januar" pill with a calendar icon, two decorative snowflakes
  (`aria`-hidden equivalent: `accessible={false}` on `Icon`). Three i18n keys replaced the old one-line
  banner text (`paywallChristmasTitle`, `paywallChristmasSub`, `paywallChristmasUntil`, DE + EN).
- A generic **"-25 %" corner badge** on `PlanOption` (`subscription.tsx`): a new `discountBadge` prop, shown
  whenever a coupon applies to that term (`yearOffer` / `lifeOffer`), not Christmas-specific — any future
  coupon (partner link or campaign) gets the same badge automatically. New i18n key `couponDiscountBadge`
  (`−{pct} %`).
- Verified end to end on the same real Android device as before (sideload, App Review login): had to fully
  **uninstall and reinstall** the preview APK (not just `pm clear`) before expo-updates would pick up the
  newest manifest — a plain relaunch or app-data clear kept re-resolving an hour-old cached manifest even
  though `curl`-ing the update endpoint directly already returned the latest one; this looks like a
  client-side caching quirk of this specific test device, not a server issue (confirmed the server/CDN was
  already serving the right manifest throughout). Screenshots confirm both the banner and the badge on both
  plan cards.
- Published to `preview` first, verified, then to **`production`** (both platforms) on the owner's explicit
  go-ahead in chat — live immediately since the campaign's own date gate had already started (23 Dec).

**Christmas e-mail to sign-ups without a plan (2026-12-24, owner decision):** one mail in the shared
layout (`renderLayout`, Mailjet, tracking off, tag `weihnacht_2026`, reply-to `contact@park-shield.de`) to the 8 active
accounts created since 2026-12-18 without any contract: thanks, the 25 % offer until 1 January and the code
`WEIHNACHT25`. To do: honour „Abmelden“ replies in the `contact@`
mailbox by hand; no further mailing before an opt-in exists in the app and the lawyer has seen it.
Script and hash-only send log: `.local/marketing/email/` (git-ignored, one laptop).

## 95. Tracking number is optional in ops (2026-12-24, owner decision, live on both servers)

Order page in ops, „Als versendet markieren“: „Sendungsnummer (optional)“. Empty = a plain letter:
`POST /ops/v1/orders/:id/shipped` stores `tracking_number` NULL and the e-mail `decal_shipped` leaves the
„Sendungsnummer: …“ sentence out; a filled-in number still needs 6 to 64 characters. App texts and the help
article no longer promise a tracking number („Sie bekommen eine E-Mail, sobald er unterwegs ist“).
No migration. Tests: `back-office.test.ts`, `templates.test.ts`. Deployed 2026-12-24 with
the owner's OK: test server `9eac553`, production **`v1.0.22`** (same commit). Not clicked through in the ops
browser (staff passkey needed). The app texts go out with the next
app version, no EAS Update (owner decision 2026-12-24).

## 96. Monthly plan and 7-day store trial (2027-01-01, on the test server; production unchanged)

Owner decision 2027-01-01; the owner reports that the lawyer accepted the proposal. Design and states:
`docs/superpowers/specs/2027-01-01-monthly-trial-design.md`. Migration `20270101000000_trial_and_monthly`.

- **Trial:** protection at once with a random QR code (never from the sticker stock), no sticker order, free or
  paid (409 `trial_active`), no payment@ mail. Reminder by e-mail and push 2 days before it ends.
- **First payment:** only when RevenueCat says so (`period_type` is no trial, no billing issue, no refund, price
  not zero). Once per contract: payment@, push "sticker available", free order, prompt on Start.
- **Trial code after the order:** today's change-over, until the new sticker is tested or 14 days after shipping.
- **Switches** `plans.monthly_enabled`, `trial.enabled` (ops → Einstellungen; the app reads `/v1/app/config`).
- **Tested on a Galaxy S25 (Expo Go, local stack, fake store):** sign-up, trial, car, self-print step, real scan
  page and test alert, failed charge, first payment sent twice (one payment), free order in stock mode, refund (scan
  page inactive). Found and fixed there: no sticker prompt on Start after the payment, yearly and monthly both marked
  as chosen, "Kostenlos testen bis" after a failed charge. The paywall was checked with a simulated store answer.
- **Real Google Play purchase passed on the test server (2027-01-01, `f05dbe1`, EAS Update `preview` `2419310d`):** yearly
  trial with Google's test card on the Galaxy S25 (sideloaded preview build). Play shortens 7 days to 3 minutes.

  | Step | Result |
  | --- | --- |
  | Paywall with `WEIHNACHT25` | the coupon price, no trial; coupon removed → the trial with the date and the price |
  | Purchase, app killed before the answer | `INITIAL_PURCHASE` → `active`, trial end set, no payment, one contract confirmation |
  | After the trial's end, before Google's event | still no payment (never inferred from the time) |
  | `RENEWAL` 39 s later | `first_paid_at`, one payment of 19,99 €, free sticker order open |
  | Cancelled in Google Play | `CANCELLATION` → no renewal, active until the period ends |

- **Play Console:** `parkshield_monthly` / `monthly` (1,99 €, Germany) active. Offer `trial-7d` active on the monthly and
  the yearly plan: 7 days free, tag `rc-ignore-offer`, only for users who **never had any subscription** in the app. License
  testers (list „ParkShield intern“): the phone's two other Google accounts added with the owner's OK.
- **Trap:** a sideloaded build buys with another Google account of the phone than the one the Play Store shows. „This
  version of the application is not configured for billing“ = that account is no license tester.
- The test account is the App Review account (`PS-2026-000068`): its contract is cancelled and must have ended before the
  next review (§87). Push was not checked on it (notifications are off there).

**To do before switching on, in this order:**

1. ✅ Play Console (2027-01-01, above).
2. App Store Connect: `parkshield_monthly` in the group "ParkShield", with a 7-day free introductory offer. The yearly
   product gets its offer only once most customers have the new version: Apple applies it in every version.
3. ✅ RevenueCat for Android (§96b). The iOS product follows with step 2.
4. ✅ Test server with both switches on (audited) and the yearly trial, the monthly plan and the declined card on
   Android (§96b). Open: the monthly plan's trial and everything on iOS.
5. The lawyer reads the final wording (`LEGAL_REVIEW.md` §26). The new AGB paragraph goes live with the next server
   release even while the switches are off.

**Open decisions:** a refund after the order but before packing does not stop the free sticker (the rule of
2026-11-22 for confirmed orders). With 1,99 € a month that costs more than it earned. Pay first (`signup.pay_first`)
does not show the trial or the monthly plan; do not switch both on together.

### 96a. Start here: for the next agent (2027-01-01)

**Where it stands.** Code complete and pushed to `main`, CI green. Test server runs `f05dbe1` with
`plans.monthly_enabled` and `trial.enabled` on; the app part is on the EAS channel `preview` (runtime 1.7.0; `main` is 1.8.0 since §96f). Production
(server, app channel, switches) has nothing of this. The yearly trial and the
monthly plan (without its trial) are proven with real Google Play purchases.

**Next steps, in this order:**

1. ✅ Monthly plan in RevenueCat and its purchase (§96b).
2. **The monthly plan's 7-day trial on Android.** The sideloaded build always buys with `and2222row`, whatever account the Play
   Store shows, and that account has used its trial. Either install a build from Play internal testing with an account
   that never subscribed (it uses the installing account), or use Google's „Play Billing Lab“.
3. ✅ A store refund stops the free sticker that is not packed yet (§96c).
4. **iOS:** products prepared, not submitted (§96d). TestFlight build 1.8.0 (24) is up (§96f). Next: a sandbox purchase (`docs/test-guide.md` §12c), the review screenshot.
5. Lawyer wording (`LEGAL_REVIEW.md` §26), then production: server release tag, switches, app release (§49). Only on the
   owner's word.

**Not tested:** the „trial ends soon“ push on a device, the 2-day reminder with a real store
trial (store sandbox trials are minutes long, so it never fires there by design), packing and shipping after a trial on the
test server (covered by API tests).

**Left behind on purpose:** the App Review account `PS-2026-000068` on the test server has a car „Testwagen“ (stock
code no. 5) and a cancelled test contract; no sticker was ordered. Local dev DB: account `trial1@example.de`.

**Working notes for this PC:**

- Play Console: the ParkShield developer account is the **second** Google account in Chrome (`/console/u/1/`, „Diyar
  Hussein“). `u/0` is another developer account: do not touch it.
- Phone over USB: `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe`. The installed app is the sideloaded preview build; a
  new EAS Update applies on the second start. Look at Google's sheet before buying: it must say „Test card“ and „You will
  not be charged“.
- Local stack: start Docker Desktop, `docker start valkey` (port 6380), then `bash .local/dev-fakes.sh`. After an unclean stop
  PostgreSQL (port 5434) needs several minutes of recovery: wait, do not kill it.
- Without a store: put a subscriber into Valkey as `dev:store:<user id>` (`FakeStore`) and post an event to
  `/v1/webhooks/revenuecat` with `authorization: dev-revenuecat-webhook`. Expo Go never shows the store paywall.
- E2E: `.env` has an old LAN address and the store links, which make tests fail. Run with
  `WEB_BASE_URL=http://localhost:3000`, and the store-link and accessibility tests against a web app started with
  `APP_STORE_URL= PLAY_STORE_URL=`.
- The API suite runs four times faster in shards: one database (`TEST_DATABASE_URL`) and one `TEST_VALKEY_DB` per
  `vitest --shard`. Do not run the app's Jest tests at the same time (timeouts).
- The disk was full once (about 5 to 12 GB free): run Playwright with `--trace off` and watch the space.
- npm is set to the `http` registry here: `npm audit` and updates need `--registry=https://registry.npmjs.org/`.

### 96b. Monthly plan bought for real, declined card, push (2027-01-01, evening)

RevenueCat (project ParkShield): `parkshield_monthly:monthly` imported from Play, attached to `parkshield_pro`, package
`$rc_monthly` in offering `default`. Released app versions ask for the annual and lifetime packages by name and do not show it.
All on the Galaxy S25 against the test server, Google test cards:

| Check | Result |
| --- | --- |
| Paywall | „Monatlich · €1.99“ from the store; no second trial for an account that had one; only the chosen plan marked |
| „Test card, always declines“ | no contract, no payment |
| Purchase | `active`, `month`, one payment 1,99 €, one contract confirmation |
| Renewal (a month is 5 minutes in the sandbox) | one `renewal` of 1,99 € |
| Cancelled in Google Play | active to the end of the month, then `expired` |
| Push „Ihr ParkShield-Aufkleber ist jetzt verfügbar!“ | arrived on the phone (outbox event `trial.paid` queued by hand on the test server) |

**Fixed:** after a declined card the app said purchases are blocked by parental controls: Google Play reports both with the same
code. On Android it now says that Google Play declined the purchase and nothing was charged (`storeErrDeclined`, EAS Update
`preview`, checked on the phone). This is an old fault, so production still has it until the next app release or update.

Both test contracts have ended. Notifications are now allowed for the test app on the phone.

### 96c. A store refund cancels the free sticker (owner decision, 2027-01-01)

When Google Play or Apple refunds the contract, `OrdersService.cancelFreeAfterRefund` cancels the free sticker order that is
still `paid`; ops can no longer pack it. The customer gets the free order back, so a later payment opens it again.

| Order at the time of the refund | What happens |
| --- | --- |
| free, `paid` (not packed) | `canceled`, free order given back (welcome print or ops replacement) |
| `in_production`, `packed`, `shipped` | unchanged |
| sticker the customer paid for (3 €) | unchanged |
| another contract of the account is live | unchanged |

Not changed: a **withdrawal** on our side (`/widerrufen`, Stripe) still sends a confirmed sticker, because its value (3 €) is kept
from the refund. A welcome letter that already exists for a cancelled order stays in ops → Willkommensbriefe; do not post it.
Tests: `billing/trial.test.ts`, „a store refund and the free sticker“. Not yet tried with a real refund in the Play Console.

### 96d. iPhone: monthly plan prepared, nothing submitted (owner's go-ahead, 2027-01-01)

| Where | State |
| --- | --- |
| App Store Connect, group „ParkShield“ | `parkshield_monthly` (Apple ID 6855233334), 1 month, **1,99 €**, Germany only, not in future countries; „Prepare for Submission“ |
| Introductory offer | free for the first week, Germany, from 2027-01-01, no end date, **monthly only**; USA since 2027-01-02 for TestFlight only (§96g) |
| German texts | „ParkShield Monatsabo“ / „QR-Schutz fürs Auto, 1 Fahrzeug, monatlich kündbar“ (no sticker: none is sent in the trial) |
| RevenueCat | imported, attached to `parkshield_pro`, iOS product of `$rc_monthly` in offering `default`; shows „Missing Metadata“ until Apple has the review screenshot |

- **No trial on `parkshield_yearly`, on purpose:** Apple applies an introductory offer in every released app version at once, and
  those versions and the production server do not know the trial. Add it only after the new version is out (spec, „Apple“).
- Still missing for the submission: the review screenshot (the paywall with the monthly plan on an iPhone). Submit it together
  with the new app version, never alone.
- The monthly plan is level 2 in the group, the yearly one level 1: a switch from month to year takes effect at once and Apple
  refunds the rest of the month. Same level = the switch waits for the next renewal. Decide before the submission.

### 96e. Declined-card message live for store users (2027-01-01, owner's request)

- EAS Update to **`production`**, runtime 1.7.0, both platforms: Android update `01a2d30f`, iOS group `8d01ef8b`. Branch
  `hotfix/app-1.7.0-declined-card` (`b76db7c`) = the code already live there (`93f104e`, §94) **plus this one fix**. Nothing else from
  `main` went out: no trial, no monthly plan, no shipping texts of §95. The next 1.7.0 hotfix starts from this branch.
- Checked: test red then green, app tests 803 passed, and both published bundles downloaded and compared with the old ones (same
  function count, three more strings, same store keys, server address and config). Not clicked through in a store build.
- Undo: republish the group before it (`eas update:republish --group`): Android `2aaed478`, iOS `423c8fe9`.
- iPhone keeps the old text on purpose: there, code 3 means that purchases are blocked on the device.

### 96f. TestFlight 1.8.0 (24) for the monthly plan (2027-01-01, owner's request)

- `main` is now **1.8.0** (1.7.0 is in the stores, Apple takes no more builds for it; §49 step 5).
- iOS **1.8.0 (24)**: EAS `d09aec24`, commit `5f093dc`, profile `testflight` (test server, channel `preview`), uploaded with submission
  `431e90d0` for the internal group „Team (Expo)“. Nothing was submitted for review. **Never pick build 24 for the App Store:** it
  talks to the test server. Build 23 does not exist (its upload broke off).
- Purchase test on an iPhone: `docs/test-guide.md` §12c. Not done yet.
- **EAS Updates from `main` no longer reach 1.7.0 test builds**, such as the sideloaded app on the Android test phone. It needs a 1.8.0
  `preview` build before the next Android test of new code.
- `.easignore` (new) keeps marketing videos and servers out of the upload. It replaces every `.gitignore` for EAS, so keep it in step.
  Git history alone is 238 MB, and from this PC the big upload broke off. Build without it, from a clean and pushed tree:
  `cd apps/mobile && EAS_NO_VCS=1 EAS_PROJECT_ROOT=C:/Users/dodo/parkshield-v1 npx eas-cli build --platform ios --profile testflight
  --auto-submit-with-profile=testflight --message "… (<commit>)"`. Expo then shows no commit, so put it into the message.

### 96g. „7 Tage kostenlos“ on every screen before the plan (2027-01-02, owner-approved mockups, test version only)

- **Screens** (`apps/mobile/src/components/trial.tsx`): last welcome slide, Start without a plan, Warnungen and Fahrzeuge without a plan
  (new accounts only), paywall (yellow badge per plan, timeline „So läuft Ihre Testphase“, notice for Lifetime). Looked at on the
  Galaxy phone in Expo Go with a faked store.
- **Two sources.** Before the paywall the server's switches decide (`monthlyEnabled`, `trialEnabled`, now also in the public
  `GET /v1/app/signup-mode`), so the texts say „für Neukunden“. On the paywall only the store's own answer counts.
- „Kostenlos testen“ opens the paywall with `trial=1`: the plan that has a trial is selected (on iPhone now monthly, because yearly has no
  Apple offer before the 1.8.0 release, §96d). Everywhere else yearly stays selected.
- **iPhone finding (2027-01-02): Apple granted the trial, but the paywall had not shown it. The cause is not proven.** What is known:
  RevenueCat iOS 5.103.1 keeps Apple's „not eligible“ until its customer info changes, and others report that StoreKit says „not eligible“
  in the sandbox although the purchase sheet gives the trial. The tester's Apple Account had an old yearly plan and a Lifetime. Our own
  code also hid every error. Fixed: an error or „unknown“ is asked again (after 0.5 and 1.5 s). „Not eligible“ stays without a trial.
- **Next:** on test builds the paywall says why a plan has no trial („Hinweis für Tests: yearly: no_offer, monthly: ineligible“; never
  on the live server). Open it on the iPhone, once with the old and once with a fresh Apple Account. `ineligible` with a fresh account
  would mean that real customers are affected: solve that before the release.
- Before customers see it: lawyer (`LEGAL_REVIEW.md` §26 item 6), server release, yearly offer in App Store Connect.

**iPhone test of this version (owner, 2027-01-02, 02:56): `yearly: no_offer, monthly: no_offer`, prices in dollars.** So Apple did not refuse
the account: it sent no trial at all. The monthly trial exists for **Germany only** (§96d), and TestFlight answered with US product data.
The tester's App Store country **is** Germany, and the App Store version shows euro on the same phone. So it is TestFlight: many
developers report US prices there while Apple's purchase sheet is right (Apple forum threads 850665, 845478, 855306; RevenueCat's sandbox
docs say the same). It also fits the earlier test: no trial on the paywall, but the purchase started one. That the missing trial comes from
the same US data is our conclusion, not proven. Another Apple Account does not help.

- **Seen on an iPhone (2027-01-02, reported by the owner):** a second tester's TestFlight shows the trial on the monthly plan and none on the
  yearly one, as set up. That was before the US offer below started. Not known: the currency there, and no purchase was reported. So the
  paywall works when Apple sends the trial; still to be seen once in the App Store version after the release.
- **USA added to the monthly trial for TestFlight (owner's yes, 2027-01-02):** a second introductory offer on `parkshield_monthly`, United
  States, free for the first week, from 2027-01-02, no end date. The plan is still sold in Germany only (1 of 175 countries) and „Prepare for
  Submission“. It starts on 2 January US time, so it can show from about 10:00 German time. If the plan is ever
  sold in the USA, this trial applies there.
- Test builds add the store's country to the note. TestFlight can say „store: DEU“ and still send dollars: trust the prices.

**Bright line under the welcome photo** (same test): a photo height such as 345.33 pt is rounded to pixels separately for the photo and
for the fade, and one row of the photo stayed bare. Reproduced on the Galaxy with a forced height and gone there with the fix
(`photo-hero.tsx`: the photo ends 1 pt above the fade). Not yet seen on an iPhone.

## 97. Release 1.8.0 to customers: monthly plan and 7-day trial (2027-01-02)

Owner: „اعمل إصدار 1.8.0 للزبائن“; the owner reports that the lawyer approved everything (`LEGAL_REVIEW.md` §26).

- **Server:** extra production backup by hand (restore check ok), then **`park-shield.de` runs `v1.0.23` (= `1471764`)**: migration
  `20270101000000` applied, all pages answer 200, no errors in the logs, existing contracts unchanged, new AGB paragraph live.
- **Switches in production:** `plans.monthly_enabled` and `trial.enabled` **on** (SQL with audit rows), so that the reviewers see the
  plan. Only app 1.8.0 reads them; older apps do not change.
- **Store builds** (profile `production`, server `park-shield.de`, from `450f878`, app code = `1471764`): iOS **1.8.0 (25)** EAS
  `0cd5c6cc`, Android **1.8.0 (23)** EAS `39653d01` (AAB). iOS build 24 is the TestFlight build against the test server: never pick it.
- **App Store Connect:** version 1.8.0 with description, „What's New“ and review notes (`docs/store-listing.md`), **manual release**.
  `parkshield_monthly` has its review screenshot (the owner's TestFlight paywall) and a note; levels stay yearly 1, monthly 2 (month to
  year at once, year to month at the end of the year). It must go to review **together with** the version.

- **iOS 1.8.0 (25) and `parkshield_monthly` submitted together 2027-01-02, 04:00:** both „Waiting for Review“.
- **Google Play, sent 2027-01-02:** the owner uploaded the AAB; release 23 (1.8.0) (full rollout, Germany) and the store description with
  the new prices are in review together. Managed publishing is off: both go live when Google approves.
- **Not verified:** the monthly trial on Android with the real store, and a trial purchase on an iPhone.

**Release day (iOS), in this order:**

1. Apple approved both → App Store Connect → `parkshield_yearly` → introductory offer: Germany, free, first week, no end date.
2. Press **Release**. Check in the App Store version: trial on yearly and monthly, Lifetime notice.
3. When iOS and Android are both live: tag `app-v1.8.0` = `450f878`, raise `version` to `1.9.0` on `main` (§49).

Until then publish no EAS Update to `production`. **Seen in the Play Console (not fixed):** crash
`PrintDocumentAdapter.printFailed` in 1.7.0 (2 users, 5 times, from `expo-print` when printing the sticker).
