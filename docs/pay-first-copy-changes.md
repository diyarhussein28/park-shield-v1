# Pay first — copy changes for the owner and the lawyer

Generated on 2026-12-20 from the diff of `apps/mobile/src/lib/i18n.ts` and `packages/i18n/src/messages/{de,en}.ts`
between `bc09527` (before pay first) and `de36570` (after it), plus `apps/api/src/mail/templates.ts`.
**No legal text the lawyer approved was changed:** the diff contains only added keys (no key changed, none removed),
and `LEGAL_REVIEW.md` §1–§23, the legal pages and `LEGAL_DOC_VERSION` are untouched. The paywall's order buttons,
immediate-start declaration, sticker notice and renewal sentence are unchanged. The owner confirms the German wording
before the production build. Counts: 10 new app keys, 1 new e-mail, 18 new ops keys (German and English each).

## For the lawyer

- **Paywall (§ 312j page), without an account:** unchanged buttons and legal lines. New: the link `paywallSignIn`
  „Schon Kunde oder Gratiszugang? Anmelden“ below the order block, and the order itself: the paywall comes right after
  the welcome slides, before any e-mail address. `couponSessionChanged` is the message when a sign-in under the open
  paywall changed the account (the coupon was checked again and the person must tap again).
- **„Konto sichern“ screen (new):** `secureTitle`, `secureIntro` („Ihr Kauf ist erfolgt. Die Vertragsbestätigung
  senden wir an diese E-Mail-Adresse.“), `secureEmailUnavailable`, `securePendingBack`, `movePurchaseBanner`. Mentions the
  contract confirmation (§ 312f BGB) and that the app cannot be used before the code is entered (`LEGAL_REVIEW.md`
  §24 Q1).
- **E-mail `secure_account_code`:** says „Sie haben ParkShield gekauft“ and that the contract confirmation follows to
  this address after the code. Sent before the confirmation, contains no contract data.
- Questions: `LEGAL_REVIEW.md` §24.

## For the owner

- Confirm the German wording of the ten app keys, the e-mail and the ops texts below.
- `securePendingBack` („Zurück zum Tarif“) was a controller ruling; owner OK pending.
- **Proposal, not built:** the recovery sign-in screen (`/anmelden` after „Anmelden“ on „Konto sichern“, address
  filled in) has no line that explains why the address is there. A new key would need your OK.
- Step numbers: paywall „Schritt 1 von 3“, „Konto sichern“ „Schritt 2 von 3“, notifications „Schritt 3 von 3“ (existing
  key `signUpStep`).

## App texts (`apps/mobile/src/lib/i18n.ts`), all new

| Key | German | English |
| --- | --- | --- |
| `signUpNextSecure` | Konto sichern – mit Ihrer E-Mail-Adresse | Secure your account – with your e-mail address |
| `secureTitle` | Fast geschafft – Konto sichern | Almost done – secure your account |
| `secureTitleHighlight` | Konto sichern | secure your account |
| `secureIntro` | Ihr Kauf ist erfolgt. Die Vertragsbestätigung senden wir an diese E-Mail-Adresse. | Your purchase is complete. We will send the contract confirmation to this e-mail address. |
| `secureSubmit` | Bestätigen | Confirm |
| `secureEmailUnavailable` | Diese E-Mail-Adresse können wir nicht verwenden. Bitte geben Sie eine andere ein. | We cannot use this e-mail address. Please enter another one. |
| `securePendingBack` | Zurück zum Tarif | Back to the plan |
| `movePurchaseBanner` | Ihr Kauf wird noch mit Ihrem Konto verbunden. Öffnen Sie ParkShield dafür auf dem Gerät, mit dem Sie gekauft haben. | Your purchase is still being joined to your account. Open ParkShield on the device you bought it with. |
| `paywallSignIn` | Schon Kunde oder Gratiszugang? Anmelden | Already a customer or free access? Sign in |
| `couponSessionChanged` | Sie sind jetzt angemeldet. Wir haben den Gutschein für Ihr Konto neu geprüft. Bitte prüfen Sie den Preis und tippen Sie erneut. | You are signed in now. We checked the voucher again for your account. Please check the price and tap again. |

Changed keys: none. Removed keys: none. Reused unchanged: `payButton`, `lifetimePayButton`, `storeErrOtherAccount`,
`obHaveAccount`, `signUpStep`.

## E-mail `secure_account_code` (new, `apps/api/src/mail/templates.ts`)

German. Subject: „Ihr Code zum Sichern Ihres ParkShield-Kontos: {code}“. Body: „Hallo,“ / „Sie haben ParkShield
gekauft. Mit diesem Code bestätigen Sie Ihre E-Mail-Adresse:“ / the code, „Gültig für 15 Minuten“ / „Geben Sie den
Code in der ParkShield-App ein. Danach senden wir Ihnen die Vertragsbestätigung an diese Adresse. Wenn Sie nichts
gekauft haben, können Sie diese E-Mail ignorieren.“

English. Subject: „Your code to secure your ParkShield account: {code}“. Body: „Hello,“ / „You bought ParkShield.
With this code you confirm your e-mail address:“ / the code, „Valid for 15 minutes“ / „Enter the code in the
ParkShield app. Then we will send the contract confirmation to this address. If you did not buy anything, you can
ignore this e-mail.“

The shared layout (help line, footer, company data) is unchanged.

## Ops texts (`packages/i18n/src/messages/{de,en}.ts`), all new, staff only

| Key | German | English |
| --- | --- | --- |
| `funnel_paywall_signin_tap` | Bezahlseite: „Anmelden“ getippt | Paywall: “Sign in” tapped |
| `funnel_secure_view` | Konto sichern gesehen | Secure account seen |
| `funnel_secure_code_sent` | Konto sichern: Code angefordert | Secure account: code requested |
| `funnel_secure_done` | Konto gesichert | Account secured |
| `funnel_secure_existing` | Konto sichern: bestehendes Konto | Secure account: existing account |
| `funnel_restore_tap` | „Käufe wiederherstellen“ getippt | “Restore purchases” tapped |
| `kpiPaidUnsecured` | Bezahlt, Konto nicht gesichert | Paid, account not secured |
| `unsecuredTitle` | Bezahlt, Konto nicht gesichert | Paid, account not secured |
| `unsecuredIntro` | Verträge von Konten ohne E-Mail-Adresse: Der Kauf ist erfolgt, „Konto sichern“ fehlt noch. Keine personenbezogenen Daten, nur Vertragsnummer, Store und Kaufdatum (die neuesten 200). | Contracts of accounts without an e-mail address: the purchase is done, „Secure account“ is still open. No personal data, only contract number, store and purchase date (the newest 200). |
| `unsecuredCaption` | Verträge ohne gesichertes Konto | Contracts without a secured account |
| `unsecuredEmpty` | Keine bezahlten Konten ohne Sicherung. | No paid accounts waiting to be secured. |
| `unsecuredColContract` | Vertragsnr. | Contract no. |
| `unsecuredColStore` | Store | Store |
| `unsecuredColStatus` | Status | Status |
| `unsecuredColDate` | Kaufdatum | Purchase date |
| `noEmail` | Dieses Konto hat noch keine E-Mail-Adresse (Kauf ohne „Konto sichern“): Ein Anmeldelink ist nicht möglich. | This account has no e-mail address yet (purchase without „Secure account“): a sign-in link is not possible. |
| `noEmailTitle` | Ohne E-Mail-Adresse (nicht gesichert) | No e-mail address (not secured) |
| `k_signup_pay_first` | Erst kaufen, dann E-Mail: Kauf im Store vor der Anmeldung anbieten | Pay first, e-mail after: offer the store purchase before sign-in |
