# Real demo: the subscriber's app, read-only, with a real test alert — design (2026-12-18)

## Intent

The demo built earlier on 2026-12-18 (`apps/mobile/src/app/demo/*`, `components/tour.tsx`) walks the visitor
through four made-up screens with a dimmed spotlight, a pulsing yellow ring and a yellow bubble at the same
time. The owner tested it on an iPhone and rejected it: too complicated, unprofessional, two yellow frames on
every step, tiring for the eyes, and the scanner page is a fake window inside the app.

What the owner wants instead (his words, 2026-12-18):

- The visitor sees **literally the same pages and screens a subscriber has** right after subscribing: the four
  tabs and every screen behind them. Everything is **read-only**.
- The data is **the same for every visitor**: one demo car, one **real** sticker (the real decal design with a
  real QR code).
- Explanations say **only what the visitor has to do**, one paragraph at a time, each closed with
  **„Verstanden“**. No spotlight, no rings, no second frame.
- The visitor then **does the steps himself**, at his own pace: looks around, opens his car, taps
  **„Aufkleber testen“**.
- „Aufkleber testen“ is **the only action that works**. It opens **the real scanner page on the website**,
  the visitor picks a problem and sends it, and **a real push notification** arrives on his phone, exactly as
  for a subscriber (owner decision 2026-12-18: real push from the server, not a link back into the app).
- The alert is a **real alert, not a sticker test** (owner decision 2026-12-18): the same push text, scanner
  page and alert detail a subscriber sees when a stranger sends an alert, without the „Test“ banner or chip,
  only a small demo note.

Why: about 117 downloads led to only 14 sign-up codes (handover §82). Visitors leave before they understand
what they would pay for. Seeing their own future app and receiving a real alert is the strongest argument.

## Goals

1. Demo mode renders the real app (tabs Start, Warnungen, Fahrzeuge, Konto and the screens pushed from them)
   with fixed demo data, without an account.
2. Every change is refused politely („In der Demo nicht möglich“); nothing reaches the real owner API.
3. „Aufkleber testen“ on the demo car opens the real scanner page (`/s/<code>` on the website); sending there
   delivers a real FCM push with the generic ParkShield text to this phone.
4. Tapping the push (or opening the app) shows the real alert detail screen with that alert; „Ich komme“ (and
   the other replies) work and the scanner page shows the reply live, as for a real alert.
5. A short coach: one card at a time, plain text, „Verstanden“. A permanent, quiet demo bar with a way out to
   the sign-up (signed out) or the paywall (signed in without a plan).

## Non-goals

- No chat, no photos, no „Bin gleich zurück“, no escalation (reminder push, SMS) in the demo.
- No demo inside the website; the website's scanner page is only the place the visitor sends from.
- No change to the real owner flows, the real alert pipeline or its limits.
- No account, no stored personal data for demo visitors.

## Anti-goals (a failure even if it works)

- Any yellow ring, spotlight, cut-out or two highlighted boxes at once.
- A fake scanner page inside the app.
- A demo alert that reaches a real owner, or a real alert that reaches a demo phone.
- A demo visitor able to change, order, pay or delete anything, or to call the real owner API.
- Push token or anything else of the visitor kept longer than needed.

## Approaches considered

1. **Real push from the server (chosen by the owner).** The app asks for notification permission (needed for
   the real product anyway), sends its FCM token to a new demo endpoint and gets a short-lived demo session.
   The real scanner page, opened with that session, creates a *demo alert* kept in Valkey; the API pushes to
   that token. The scanner page polls the existing status endpoint and sees the reply. Cost: API and website
   work, a deploy, a privacy-policy line about the push token kept for one hour.
2. **Link back into the app.** After „Senden“ the website opens `parkshield://demo/...` and the app shows a
   local notification. No server work, but not a real push, iOS asks „Öffnen in ParkShield?“, and the scanner
   never sees the reply. Rejected by the owner.
3. **A real demo owner account and vehicle in the database.** Real pipeline end to end, but every demo phone
   would be a device of the same owner and get everyone's demo alerts. Rejected (anti-goal 3).

## Design

### Demo data (packages/shared)

`packages/shared/src/demo.ts` (replacing `demo-qr.ts`): the fixed demo car (nickname „Mein Auto“, plate shown
as „PS-DEMO 1“ only if the real screens show plates), the fixed demo code `DEMO_CODE` (a string that can never
be a real decal code; it must fail `normalizeCode`'s real-code format or be reserved), the scan URL
`${SCANNER_BASE_URL}/s/<DEMO_CODE>`, and the fixture payloads the app serves in demo mode (see below). Shared so
the API test can check the demo code is reserved and the website can recognise it.

### App: demo mode (apps/mobile)

- `lib/demo-mode.tsx`: a context `DemoMode { active, sessionId?, start(), end() }`. The active flag is in
  memory only (an app restart leaves the demo); the `sessionId` and its expiry are kept in SecureStore for at
  most one hour, so a push that cold-starts the app (Android often kills it while the visitor is in the
  browser) still opens the demo alert and re-enters demo mode. `start()` is called from the existing entry points (welcome slides „Demo ansehen“,
  paywall „Erst ausprobieren: Demo ansehen“) and navigates to the tabs.
- **One switch in `lib/api.ts`:** while the demo is active, `api()` never calls the real owner API. GET paths
  the real screens use are answered from fixtures (profile, plan = active yearly, vehicles = the demo car with
  its decal, alerts list = empty as right after
  subscribing plus the session's demo alerts from `GET /v1/app/demo/alerts`, alert detail of a demo alert, channels with push on and no SMS number, preferences, orders = the free
  sticker shipped, protection score 100 %, app config, unseen count …). The builder lists every GET the
  reachable screens call and gives each a fixture; an unknown GET returns an empty, harmless shape. Every
  non-GET throws a `DemoReadOnly` error; `errorText()` turns it into „In der Demo nicht möglich. Mit
  ParkShield können Sie das hier selbst einstellen.“ Exceptions that go to the real demo API: `POST /v1/vehicles/<demo car>/test-window`, the demo alerts list
  and detail, the seen call and the reply buttons; the funnel counter keeps its own call.
- **Gate:** `gateTarget()` lets a signed-out visitor stay in `(tabs)` and the pushed screens while the demo
  is active; ending the demo returns to the normal gate (sign-up when signed out, paywall when signed in
  without a plan).
- **Decal image:** the real screens show `decalPreviewUrl()` (an authenticated API image). In demo mode it
  points to a public, cached image of the real decal design with the demo QR (`GET /v1/demo/decal.svg`,
  rendered by the existing decal renderer), so the visitor sees the real sticker.
- **Demo bar:** a slim bar under the header on every screen: „Demo – nichts wird gespeichert“ and a text
  button „Demo beenden“. Calm colours from the existing tokens, no yellow frame.
- **Coach:** `components/coach.tsx`, one bottom card at a time over the normal screen (no dimming of parts, no
  ring), heading-free plain text and one button „Verstanden“. Shown once per demo start, step by step:
  1. On Start: „Das ist Ihre ParkShield-App – genau so, wie sie nach dem Abschluss aussieht. Sehen Sie sich in
     Ruhe um. Ändern können Sie in der Demo nichts.“
  2. Right after: „Probieren Sie es selbst: Öffnen Sie „Fahrzeuge“, dann Ihr Auto, und tippen Sie auf
     „Aufkleber testen“.“
  3. When the scanner page is opened: nothing in the app (the visitor is in the browser).
  4. When the demo alert opens: „Antworten Sie mit einem Tipp, zum Beispiel „Ich komme“. Die Person am Auto
     sieht Ihre Antwort sofort.“
  5. After a reply: „So schützt ParkShield Ihr Auto.“ with „Jetzt schützen“ (sign-up or paywall) and „Weiter
     umsehen“.
  Texts in `src/lib/i18n.ts` (DE and EN, „Sie“).
- **Notification permission:** asked when the visitor taps „Aufkleber testen“ for the first time (the real
  screen's button), with one coach card before the system dialog: „Damit die Test-Mitteilung ankommt, erlauben
  Sie bitte Mitteilungen.“ Denied → card: the test works only with notifications, how to switch them on.
- **Session:** after permission, `POST /v1/app/demo/session { pushToken, platform, appVersion, lang }` →
  `{ sessionId, scanUrl, expiresAt }`. `scanUrl` = `${SCANNER_BASE_URL}/s/<DEMO_CODE>#d=<sessionId>`. The
  test-window answer in demo mode is `{ until: expiresAt, scanUrl }`, so the real screen's „Hier öffnen“ opens
  the real page. In Expo Go (no Firebase) the session cannot be created: the coach says the test needs the
  installed app.
- **Push handling:** the existing push handler routes `kind: 'demo'` with `demoAlertId` to the real alert
  detail screen in demo mode (starting demo mode if the app was closed and the session is still valid in
  memory; if the app was killed, the push opens the demo start with a card „Die Demo ist abgelaufen“).
- **Remove** `app/demo/*`, `components/tour.tsx`, `components/demo-qr.tsx`, `lib/demo.ts` and their tests;
  keep the funnel steps `demo_open`, `demo_alert` (push opened), `demo_done` (reply sent).

### API: demo module (apps/api/src/demo)

- `POST /v1/app/demo/session` (public, `@SkipCsrf`, rate limit `demo.session_ip` per truncated IP, e.g. 10/h):
  validates the FCM token shape, creates a session: 32 random bytes base64url as `sessionId`; Valkey key
  `demo:s:<sha256(sessionId)>` = `{ pushTokenEnc (AES-GCM with the data key), platform, appVersion, lang }`,
  TTL 3600 s. Returns `{ sessionId, scanUrl, expiresAt }`.
- **Scanner side, same routes as real alerts**, branching only on `DEMO_CODE`:
  - `GET /v1/scan/<DEMO_CODE>` → page data of the demo car (no protected mode, no status, no photos, the
    normal alert types).
  - `POST /v1/scan/<DEMO_CODE>/alerts` with `demoSession` in the body → no captcha change, rate limit
    `demo.alert_session` (e.g. 5 per session) and `demo.alert_ip`; creates a demo alert in Valkey
    `demo:a:<uuid>` `{ sessionHash, type, statusTokenHash, reply: null, createdAt }` TTL 3600 s; sends one push
    through the existing `AppPushSender` with the **same title/body as a real alert** of that type
    (`push-texts.ts`, never the test text), `data: { kind: 'demo', demoAlertId }`, the alert sound only for app versions that bundle it, never a badge; answers like a real
    alert (`{ id, statusToken, … }`). Without a valid session → 409 `demo_no_session`.
  - `GET /v1/alerts/:id/status` → if `demo:a:<id>` exists, the same shape as a real status (acknowledged and
    `ownerReply` once replied). No change for real ids.
- **App side:** `GET /v1/app/demo/alerts` (the session's demo alerts, newest first), `GET
  /v1/app/demo/alerts/:id` (same shape as the real alert detail, `isTest: false`) and `POST /v1/app/demo/alerts/:id/reply { reply }`, both with
  header `x-demo-session: <sessionId>`; only the session that sent the alert may read or answer it.
- Never writes `alerts`, `alert_deliveries`, `outbox_events`, `funnel_counts` (the app counts) or the audit
  log; no personal data in logs (the push token never logged).
- Registered in `security/routes.test.ts` with their limits; limits in `RATE_LIMITS`.
- Kill switch `demo.enabled` in `app_settings` (default on, hard rule 6): off → the session endpoint answers
  409 `demo_off`, the app hides „Demo ansehen“ (`GET /v1/app/config`), the scanner page for `DEMO_CODE` shows
  the hint instead of „Senden“.
- `GET /v1/demo/decal.svg` (public, cacheable): the real decal SVG for `DEMO_CODE` with the demo car label.

### Website scanner page (apps/web)

- `/s/<DEMO_CODE>` renders the normal scanner page (same route handler, same HTML, no test banner). Differences only: a small
  notice at the top „Demo – Ihre Test-Mitteilung geht an das Handy mit der Demo“, the session from the URL
  fragment `#d=` is sent as `demoSession` with the alert, and without a session (someone scanned the QR from
  a screen) „Senden“ is replaced by „Öffnen Sie die Demo in der ParkShield-App und tippen Sie dort auf
  „Aufkleber testen““. No cookies, no storage (scanner rules stay).
- The old `/demo` page stays for the earlier QR.

### Privacy and legal

The FCM token of a demo visitor is kept encrypted in Valkey for at most one hour and only to send the demo
push; nothing else is stored. Datenschutzerklärung: one paragraph (DE/EN, `legal-content.ts`), and a new
`LEGAL_REVIEW.md` item for the lawyer. Owner decision 2026-12-18: production does **not** wait for the
lawyer's answer on this paragraph. Push payload generic (FCM is Google), as for real alerts.

### Release

Owner decision 2026-12-18: the waiting §82 release (sign-up rebuild) **waits for this demo**; the rejected demo
never reaches production. Order: API + website to the test server, the app as EAS Update to `preview`
(runtime 1.5.0, JavaScript only), phone test on iPhone and Android with the 1.5.0 test builds, then production
together with §82.

## Calls made by me (owner may correct)

- Demo session and demo alerts in Valkey with a one-hour TTL, no migration.
- Permission asked at the first „Aufkleber testen“, not at demo start.
- The QR on the demo sticker is the same for everyone and has no session; scanning it with another phone shows
  the hint instead of sending.
- Demo ends on app restart; only the session id (one hour) is kept on the phone, for a push that cold-starts
  the app.
- The Warnungen tab starts empty and shows the visitor's own demo alerts.
- Kill switch `demo.enabled`, on by default.
- Chat, photos and „Bin gleich zurück“ stay off in the demo.

## Left to the builder

The full list of GET endpoints and their fixtures; exact fixture values beyond the car and sticker; the coach
card's layout within the design tokens; test structure.
