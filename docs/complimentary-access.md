# Complimentary Access (Gratiszugang) — plan

Owner request 2026-11-29: staff grant selected people (influencers, friends and family, partners, team,
promotions) full ParkShield access without a paid plan, by e-mail address only. **Status: plan, not
built.** Implementation starts only after the owner's explicit approval.

**Progress:** all 5 phases done 2026-11-29 (§13–17), tested on an Android phone. Not deployed; the setting
`complimentary.enabled` is off by default.

## 1. Owner decisions (2026-11-29)

1. A person who already has a live paid subscription cannot get complimentary access at the same time:
   there are no real paying customers yet (only testers), so ops **refuses** the grant with „Zahlt bereits
   (Stripe/App Store/Google Play) bis …“ instead of a waiting „standby“ state. The paid subscription is never
   changed. Staff can grant again once it ended.
2. The category **Influencer** is built now. Tax and advertising questions go to the tax adviser and the
   lawyer in parallel (`LEGAL_REVIEW.md`, new section).
3. A grant is claimed only by **signing up or signing in** with the invited address (e-mail code). Changing
   an existing account's e-mail to an invited address does **not** claim it.

## 2. What exists today

- `subscriptions` is the entitlement hub (`docs/billing-unified.md`): Stripe and RevenueCat (App Store,
  Google Play) write one row per contract, `provider` says which; **one live row per account** (unique
  index `subscriptions_one_live_per_user`, live = `active` or `past_due`).
- Access is one check — „has a live row“ — in `EntitlementService` and in about 48 direct reads (scanner,
  vehicle status, reminders, code rules, ops) plus 6 SQL functions and triggers. There is no plan gating.
- `expireEnded()` (worker, hourly) ends rows after `current_period_end`.
- The first printed decal is free once per account: `users.free_welcome_print_used`, flipped by a
  conditional UPDATE under an advisory lock (`OrdersService`); further decals cost 3 € through Stripe. Deleting
  a vehicle, reinstalling the app or a new onboarding does not reset it.
- Ops: permissions in `staff_permissions` / role grants, every action audited, Customer 360, dashboard
  counts (`overview.service.ts`: `active` counts every live row today).
- Not in the product any more (so not in complimentary access either): alert e-mails (app push only),
  trusted contacts (removed 2026-11-21). Alert photos stay behind `ALERT_PHOTOS_ENABLED`.

## 3. Design: a fourth provider, plus a grants table

- `billing_provider` gets the value **`complimentary`**. An active grant is an ordinary `subscriptions` row:
  `plan = standard`, `provider = complimentary`, `interval = lifetime` (unlimited) or `year` with
  `current_period_end = ends_at`, `cancel_at_period_end = true`, `will_renew = false` (time-limited). Every
  existing access check, trigger, the scanner and the free decal then work unchanged.
- Rejected alternative: a separate entitlement table read next to `subscriptions` — it would touch every
  one of the ~54 access checks in stable code.
- New table `complimentary_grants` (the admin lifecycle before an account exists):

  | Column | |
  | --- | --- |
  | `id` uuid | |
  | `email` citext | normalised (trim, lower case), like `users.email` |
  | `category` enum | `influencer`, `friends_family`, `partner`, `team`, `promotion` |
  | `ends_at` timestamptz null | null = unlimited |
  | `note` text null | internal, max 500 characters |
  | `status` enum | `pending` (no account yet) · `active` · `expired` · `revoked` |
  | `user_id`, `subscription_id` | set when claimed |
  | `consent_confirmed` boolean | staff confirm the person agreed to be invited (§ 7 UWG) |
  | `granted_by`, `revoked_by`, timestamps | `created_at`, `claimed_at`, `revoked_at`, `invite_sent_at`, `invite_count` |

  Partial unique indexes: one open grant (`pending`, `active`) per e-mail and per user.
- Unclaimed `pending` grants are deleted after 12 months (retention job); account deletion revokes and
  erases the grant (GDPR).

## 4. Backend

- `ComplimentaryService` (`apps/api/src/complimentary/`): `grant`, `revoke`, `reactivate`, `resendInvite`,
  `claim(userId)`. `claim` runs under `pg_advisory_xact_lock(user)`, is idempotent and is called only after a
  verified e-mail code (`AuthService.verifyEmailCode` / sign-in) and when staff grant to an existing account.
- Grant to an existing account: active at once, unless the account has a live paid row (decision 1: 409
  `paid_subscription_active` with its provider and end date).
- Revoke: the row becomes `canceled` at once (scanner shows unprotected, the vehicle-status trigger clears
  the status, like any ended contract). Reactivate: a new row from the same grant. Expiry: `expireEnded()`.
- `GET /v1/billing/subscription`: `provider: 'complimentary'`, `complimentaryUntil`, unified status always
  `ACTIVE`.
- Excluded explicitly (each with a test): cancellation `/kuendigen` and withdrawal `/widerrufen` (answer
  „kein kostenpflichtiger Vertrag“), refunds, renewal reminders, Stripe portal, store sync/restore, payment@
  notifications, contract confirmation. Checkout and store purchase keep answering `already_subscribed`.
- Ops API `/ops/v1/complimentary…`, permissions `complimentary.read` and `complimentary.manage` (admin);
  every call audited (`complimentary.granted`, `.revoked`, `.reactivated`, `.invite_resent`, reads too).
- Setting `complimentary.enabled` (default off) switches grant and claim off; existing rows stay valid.

## 5. Ops app

New page „Gratiszugang“: grant (e-mail, category, unlimited or until a date, note, consent tick), list
with filters (status, category) and search, revoke, reactivate, resend invitation, free decal used yes/no
(from `users.free_welcome_print_used` and the order). Customer 360 shows a „Gratis“ badge. Dashboard:
„Zahlende Kunden“ and „Gratiszugänge“ counted separately (paid = live rows with a paying provider).

## 6. App (iOS, Android) and website

- App: after the sign-up profile, a live subscription skips `/tarif` and goes to „Fahrzeug hinzufügen“;
  `/tarif` redirects when live. „Mein Plan“ shows „Gratiszugang · unbefristet / bis <Datum>“ and hides
  cancel, withdraw, store management and receipts. JavaScript only: EAS Update for builds that have it; older
  builds still work (the API refuses checkout with `already_subscribed`).
- No code entry in the app, no purchase link for complimentary users (App Store 3.1.1 / Play payments).
- Website: no sign-in since 2026-11-24; `/kuendigen` and `/widerrufen` answer for complimentary accounts;
  invitation links to `/app`.

## 7. E-mails and documents (shared layout `mail/layout.ts`, DE + EN)

New: `complimentary_invite`, `complimentary_active`, `complimentary_expiring` (7 days before),
`complimentary_expired`, `complimentary_revoked`. Welcome letter: plan line „Gratiszugang · 0,00 €“ (queued
on claim like on checkout). Not sent to complimentary accounts: contract confirmation, renewal reminders,
payment@ mails, invoices. Paid decals keep their existing documents.

## 8. Security

E-mail code required before a claim; matching on normalised `citext`; nothing in the app or website can
create a grant; ops permission checked server-side; duplicates blocked by unique indexes; claim idempotent
under a lock; the one-live-row index makes a second free decal impossible; revocation and expiry act on the
one row every surface reads; a claimed grant belongs to the `user_id`, so e-mail changes never move it;
paid subscriptions are never touched.

## 9. Legal (to `LEGAL_REVIEW.md`)

- Influencer access in return for posts is probably a barter (tauschähnlicher Umsatz, VAT) and the posts
  need advertising labels — tax adviser and lawyer.
- Invitation e-mails only with the person's consent (§ 7 UWG): the consent tick in ops.
- AGB and Datenschutz apply as for every account; the Datenschutzerklärung names the grants table.

## 10. Phases (about 8–12 working days)

1. Migration (enum value, table, permissions), `ComplimentaryService`, claim hook, exclusions, dashboard
   split; API tests.
2. Ops page, Customer 360 badge, audit.
3. E-mails, welcome letter line.
4. App screens (EAS Update), website answers.
5. E2E for every case in §11, QA on the test server, docs; then production behind `complimentary.enabled`.

## 11. Tests

Sign-up with an invited / not invited address; without a verified code; existing account; unlimited and
time-limited; expiry and revocation (scanner, vehicle status, app); reactivation; first free decal; 3 €
decal paid, failed and cancelled; two parallel free-decal requests; two parallel claims; e-mail change to
and from an invited address; refusal for a live Stripe / App Store / Google Play row; checkout and store
purchase refused while complimentary; cancellation and withdrawal pages; ops permissions and audit
entries; every new e-mail and the welcome letter PDF; dashboard counts; the full existing suite as
regression.

## 12. Rollback

Additive only (one enum value, one table, permissions). `complimentary.enabled = false` stops new grants and
claims; staff can revoke all grants; the migration's down drops the table (the enum value stays, unused).

## 13. Phase 1 — done (2026-11-29)

- Migration `20261216000000_complimentary_access`: `billing_provider` value `complimentary`, table
  `complimentary_grants`, permissions `complimentary.read` / `complimentary.manage` (role `admin`).
- `apps/api/src/complimentary/`: `ComplimentaryService` (`grant`, `claim`, `revoke`, `reactivate`, `sweep`,
  `list`) and `OpsComplimentaryController` (`GET/POST /ops/v1/complimentary`, `POST …/:id/revoke`,
  `POST …/:id/reactivate`). Every call audited (`complimentary.granted`, `.claimed`, `.revoked`,
  `.reactivated`; the list as a read without the search text).
- Claim: `AuthService.signIn` (e-mail code, sign-in link, passkey) after `email_verified_at` is set; a
  failure is logged and never blocks the sign-in. Unlimited = `interval lifetime`; limited = `interval year`,
  `current_period_end = ends_at`.
- Worker `subscriptions.expire` (hourly) also runs `sweep()`: ends limited access at its date, moves grants
  to `expired`, deletes grants of deleted accounts and unclaimed or ended grants after 12 months.
- Setting `complimentary.enabled` (default **off**): turn it on in ops → Einstellungen before the first grant.
- Left out for complimentary rows: cancellation (`/kuendigen`, portal), withdrawal (`openFor`, matching,
  processing → `needs_review` „complimentary“), refunds (409 `complimentary`), renewal reminders, the store
  pause summary, the welcome letter (until phase 3), and the profile's „earlier contract“ check (an invited
  newcomer still signs up as new: `newAccount`, profile source `signup`).
- `GET /v1/billing/subscription`: `complimentary: { until }` (null = unlimited), `unifiedStatus: ACTIVE`,
  `cancelAtPeriodEnd: false`, no withdrawal, refund or store links.
- Ops dashboard API: `customers.activeSubscriptions` counts paying customers only, `customers.complimentary`
  the free ones (the ops page shows the new number in phase 2).
- Tests: `complimentary.test.ts` (12 cases: sign-up claim, code request only, existing account, live paid
  plan refused, duplicates/consent/past date/staff address, permissions and audited list, revoke and
  reactivate, expiry and late claim, switched off, parallel claims, free first decal then 3 €, billing
  exclusions and dashboard counts).
- Not yet: invitation and the other e-mails (phase 3, so `invite_sent_at` stays empty), the ops page (phase
  2), the app screens (phase 4).

## 14. Phase 2 — done (2026-11-29)

- Ops page **„Gratiszugang“** (`apps/ops/app/gratiszugang/`), menu group „Betrieb“ (icon gift), shown with
  `complimentary.read`. Form first: e-mail, category, unlimited or „Befristet bis …“ (end of that day), internal
  note, the consent tick (the button stays off without it). Then the count per status, the filter (status,
  category, e-mail search) and the list: e-mail, status, category, end date, account yes/no, free decal used or
  open, who granted it and when, the note, a warning when a pending grant waits for a paid plan; „Beenden“ and
  „Wieder aktivieren“ (optionally with a new end date) with `complimentary.manage`. A notice links to the
  settings while `complimentary.enabled` is off.
- Dashboard: „Zahlende Abos“ (was „Aktive Abos“, now without free access) and „Gratiszugänge“.
- Customer 360: a complimentary contract shows „Gratiszugang, unbefristet“ or „Gratiszugang bis …“, no refund
  link and no „kündigt nicht“ note.
- Settings label `k_complimentary_enabled`; permission and provider labels (DE/EN).
- E2E `complimentary.spec.ts` (desktop and mobile: grant, duplicate refused, claim through the app sign-in,
  filter and search, end, reactivate, dashboard; no menu entry and no list without the permission);
  `/gratiszugang` is in the axe sweep (`a11y.spec.ts`).

## 15. Phase 3 — done (2026-11-29)

- E-mails in the shared layout (DE/EN, `mail/templates.ts`): `complimentary_invite` (on a grant to an address
  without a verified account, and on „Einladung erneut senden“), `complimentary_active` (on the claim, a direct
  grant to a verified account and a reactivation), `complimentary_expiring` (once, 7 days before a limited
  access ends; `complimentary_grants.expiry_reminded_at`, migration `20261216000100_complimentary_mails`),
  `complimentary_expired` (when the hourly sweep ends it) and `complimentary_revoked` (only to someone who had
  the access). Mails go out after the commit; a failed mail is logged and never undoes a grant. No contract
  confirmation, renewal reminder, payment@ mail or invoice for complimentary access.
- `POST /ops/v1/complimentary/:id/resend` (pending grants only, audited `complimentary.invite_resent`); the ops
  page shows „Einladung gesendet am … (n Mal)“ and the button „Einladung erneut senden“.
- Welcome letter: the claim queues `welcome_letter.check`; the letter says „ParkShield – Gratiszugang“, „0,00 €
  (Gratiszugang, kein Abo)“, „Zugang seit …“, „Bis …, endet automatisch“ or „Unbefristet“, no „Zahlung über“
  row, and „Gratiszugang ohne Zahlung: Es wird nichts berechnet und nichts verlängert.“
- Tests: API (`complimentary.test.ts` mail case, `letters.test.ts` letter case, 10 new mail snapshots) and E2E
  (invitation mail, resend, activation mail).

## 16. Phase 4 — done (2026-11-29)

- App (`apps/mobile`, JavaScript only, so EAS Update can deliver it): `BillingProvider` has `complimentary`,
  `isComplimentary()`; the subscription summary type has `complimentary: { until }`.
- Sign-up: after the profile, the Face ID offer (`app-sperre`, `next=tarif`) checks the subscription; with
  complimentary access it goes to `/erfolg?kind=free` („Ihr Gratiszugang ist aktiv, ganz ohne Zahlung“) and then
  to the vehicles, never to the paywall. `/tarif` itself shows „Sie haben einen Gratiszugang: Eine Zahlung ist
  nicht nötig.“ and „Weiter: Auto hinzufügen“ instead of the price and the pay buttons.
- „Mein Plan“: „Gratiszugang · unbefristet, ohne Zahlung“ or „Gratiszugang bis … · endet automatisch“, the
  source „Gratiszugang von ParkShield – Sie zahlen nichts“, no sticker value line, no payment method or store
  button, the contract card says there is nothing to cancel (no cancel or withdraw button). Konto tab:
  „ParkShield · Gratiszugang“.
- Older builds keep working: the API refuses checkout and store purchases (`already_subscribed`) and their
  plan screen shows the plan as active.
- Tests: 2 new cases in `portal-screens.test.tsx` (plan and contract card, paywall skipped); app suite 199/199.

## 17. Phase 5 — done (2026-11-29)

- E2E `complimentary.spec.ts` (desktop + mobile, 6 tests): the ops flow (grant, duplicate, invitation and
  resend, claim through the app sign-in, filter and search, end, reactivate, dashboard), an owner without any
  payment (free first decal, 3 € for the next, scanner protected, „Dieser Aufkleber ist nicht aktiv“ right after
  „Beenden“ and the end e-mail) and the missing permission. Full E2E suite: 138 passed; the 5 that failed while
  the API suite ran in parallel (axe sweep, Protected Mode, `/widerrufen` footer link) pass on their own.
- Android (Galaxy S25, Expo Go against the local stack): staff invited `android-gratis@example.de`; sign-up with
  the e-mail code activated it at once (`complimentary_active` mail); name, address, mobile number with SMS
  code; the Face ID offer showed no plan hint and led to „Willkommen bei ParkShield! Ihr Gratiszugang ist aktiv,
  ganz ohne Zahlung“ — no paywall; car added („Ihr Auto ist geschützt“, „Ersten Aufkleber kostenlos bestellen“);
  „kostenlos (Willkommensdruck)“ and the free order went through (`order_received`); „Abo und Rechnungen“ shows
  „Gratiszugang von ParkShield – Sie zahlen nichts“, „unbefristet, ohne Zahlung“, no payment button, and the
  contract card „Es gibt nichts zu kündigen“; Konto: „ParkShield · Gratiszugang“.
- Fixed from the phone run: the sign-up step hint said „Als Nächstes: Tarif wählen“ on the mobile number step
  (now „Auto anlegen …“ for complimentary access), and the sticker order showed „Bei einem Widerruf des Abos
  behalten wir den Wert …“ (hidden for complimentary access; app test added).
- Open: deploy (migrations `20261216000000` and `…0100`, then `complimentary.enabled` on in ops), an EAS Update
  for the app part, and the legal questions in `LEGAL_REVIEW.md` (influencer barter / VAT, invitation consent).
- **Test server run (2026-11-29, Expo Go on the owner's Android against `test.park-shield.de`, `401ab71`):** a
  pending grant for a fresh Gmail address (`+gratis`) was claimed by the sign-up with the real e-mail code
  (grant `active`, subscription `complimentary` / `lifetime`, audit `complimentary.granted` + `.claimed`); the
  real Mailjet mail „Ihr ParkShield-Gratiszugang ist aktiv“ arrived; name, address and the owner's real mobile
  number (Twilio Verify) went through; the Face ID offer and the sign-up hint named the car, no paywall
  („Ihr Gratiszugang ist aktiv, ganz ohne Zahlung“); the car got its code `test.park-shield.de/s/…`;
  „Aufkleber drucken“ showed „kostenlos (Willkommensdruck)“ without the withdrawal notice (order not placed on
  the test server); „Abo und Rechnungen“: „Gratiszugang von ParkShield – Sie zahlen nichts“, „unbefristet, ohne
  Zahlung“; the welcome letter was created by itself (version 1). The grant was created in the database with an
  audit entry (Chrome stopped at the test site's basic auth), so no invitation e-mail went out in this run.

