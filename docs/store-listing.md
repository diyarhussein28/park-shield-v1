# Store listing — App Store and Google Play (draft, 2026-11-30)

Texts and answers for the store pages. German is the primary language (Germany only, owner decision 2026-11-29);
English is the second localization. Character limits in brackets. Nothing here promises more than the app does;
change a text here first, then in the store.

## Basics

| Field | Value |
| --- | --- |
| Name [30] | ParkShield |
| Subtitle DE [30] | Erreichbar ohne Handynummer |
| Subtitle EN [30] | Reachable without your number |
| Category | Primary: Utilities · Secondary: Lifestyle (Play: Auto & Vehicles) |
| Price | Free download, in-app purchases (monthly 1,99 €, yearly 19,99 €, lifetime 29,99 €; 7-day trial for new customers on both subscriptions) |
| Availability | Germany only |
| Support URL | https://park-shield.de/hilfe |
| Marketing URL | https://park-shield.de |
| Privacy policy URL | https://park-shield.de/datenschutz |
| Terms (EULA) | https://park-shield.de/agb (App Store: „License Agreement“ → custom, or the link in the description) |
| Copyright | © 2026 Diyar Hussein Dienstleistungen |

## Promotional text [170]

**DE:** Jemand muss Sie wegen Ihres Autos erreichen? Mit ParkShield scannt er den Aufkleber, und Sie bekommen die
Nachricht in der App – ohne dass jemand Ihre Nummer sieht.

**EN:** Someone needs to reach you about your car? With ParkShield they scan the sticker and you get the message in
the app – without anyone seeing your number.

## Keywords [100, comma-separated, no spaces]

**DE:** `Auto,Parken,QR-Code,Parkplatz,Falschparker,Abschleppen,Fahrzeug,Nachricht,Datenschutz,NFC`

**EN:** `car,parking,QR code,blocked,towing,vehicle,message,privacy,sticker,NFC`

## Description [4000]

**DE:**

> Ihre Handynummer gehört nicht hinter die Windschutzscheibe.
>
> ParkShield ist ein Aufkleber mit QR-Code und NFC-Chip für Ihr Auto. Wer ein Problem mit Ihrem geparkten Auto
> sieht – Sie blockieren eine Ausfahrt, das Licht brennt, ein Fenster ist offen, der Abschleppwagen kommt –, scannt
> den Aufkleber mit der Handykamera, wählt das Problem aus und tippt auf Senden. Ohne App, ohne Konto.
>
> Sie bekommen die Nachricht sofort als Mitteilung in der ParkShield-App und antworten mit einem Tipp: „Ich komme“,
> „In ca. 30 Min.“ oder „Bin nicht in der Nähe“. Die Person am Auto sieht Ihre Antwort live. Auf Wunsch schreiben
> Sie anonym im Chat.
>
> Reagieren Sie nicht, erinnert Sie die App nach 10 Minuten. Nach 30 Minuten ohne Reaktion bekommen Sie einmal
> eine SMS.
>
> Niemand sieht Ihre Telefonnummer, Ihren Namen oder Ihr Kennzeichen.
>
> SO FUNKTIONIERT ES
> • Konto anlegen und Ihr Auto hinzufügen – der QR-Code ist sofort fertig
> • Den ersten Aufkleber schicken wir Ihnen nach der ersten Zahlung kostenlos per Post, oder Sie drucken ihn
> selbst aus
> • Aufkleber innen an die Windschutzscheibe kleben und mit „Aufkleber testen“ prüfen
>
> PRIVATSPHÄRE ZUERST
> • Server in Deutschland, keine Werbung, kein Tracking ohne Ihre Einwilligung
> • Missbrauch melden, Absender blockieren, Ruhezeiten einstellen
> • Code jederzeit sperren, wenn der Aufkleber verloren geht
>
> PREIS
> ParkShield kostet 19,99 € pro Jahr oder 1,99 € pro Monat, inkl. 19 % MwSt., für ein Fahrzeug, alles inklusive.
> Neukunden testen das Abo 7 Tage kostenlos. Oder Sie zahlen einmalig 29,99 €, ohne Abo und ohne Testphase. Das Abo
> verlängert sich automatisch um ein Jahr oder einen Monat, wenn Sie es nicht spätestens 24 Stunden vor Ablauf
> kündigen; Sie verwalten es in den Abo-Einstellungen Ihres Apple-Accounts.
>
> AGB: https://park-shield.de/agb · Datenschutz: https://park-shield.de/datenschutz

**EN:**

> Your phone number does not belong behind the windscreen.
>
> ParkShield is a sticker with a QR code and an NFC chip for your car. Anyone who sees a problem with your parked
> car – you are blocking an exit, the lights are on, a window is open, the tow truck is coming – scans the sticker
> with their phone camera, picks the problem and taps send. No app, no account.
>
> You get the message at once as a notification in the ParkShield app and answer with one tap: „I'm coming“,
> „In about 30 min“ or „I'm not nearby“. The person at the car sees your answer live. If you like, you chat
> anonymously.
>
> If you do not react, the app reminds you after 10 minutes. After 30 minutes without a reaction you get one SMS.
>
> Nobody sees your phone number, your name or your licence plate.
>
> HOW IT WORKS
> • Create an account and add your car – the QR code is ready at once
> • We post your first sticker for free after the first payment, or you print it yourself
> • Stick it inside the windscreen and check it with „Test sticker“
>
> PRIVACY FIRST
> • Servers in Germany, no ads, no tracking without your consent
> • Report abuse, block a sender, set quiet hours
> • Lock the code at any time if the sticker gets lost
>
> PRICE
> ParkShield costs €19.99 per year or €1.99 per month, incl. 19% VAT, for one vehicle, everything included. New
> customers try the subscription free for 7 days. Or you pay €29.99 once, with no subscription and no trial. The
> subscription renews automatically for another year or month unless you cancel at least 24 hours before it ends; you
> manage it in your Apple account's subscription settings.
>
> Terms: https://park-shield.de/agb · Privacy: https://park-shield.de/datenschutz

(Google Play: the same text, „Apple-Accounts“ → „Google-Kontos“ / „Apple account“ → „Google account“.)

## App Review information (App Store Connect → App Review; Play → App access)

- Sign-in required: yes. User name: `review@park-shield.de`. Password field: the 6-digit review code
  (`REVIEW_LOGIN_CODE` in the production `server.env`; the owner reads it there, it is never written into git).
- Notes (English):

> ParkShield signs in with an e-mail address and a 6-digit code. For the review, the address review@park-shield.de
> accepts a fixed code (given in the password field); no e-mail is sent. Sign-up asks for the e-mail only (since
> app 1.5.0 with the update of 2026-12-18; older builds still ask for name, address and number). After the purchase
> the app asks for notifications and offers an optional SMS number: you may skip it, or enter the number given below
> and the same 6-digit code as the SMS code (no SMS is sent). Purchases use the sandbox. To test an alert: add a vehicle, open „Test sticker“ – it
> opens the scan page of your own sticker, where you can send a test alert to yourself. The app is for Germany
> only; the UI is German and English (Konto → Sprache).
> Mobile number for the review: (the review number, see `REVIEW_LOGIN_PHONE`).

- Contact: owner's name, phone and `contact@park-shield.de`.

### Notes addition for version 1.3.0 (store coupons, Guideline 3.1.1)

Add this paragraph to the notes above when 1.3.0 is submitted:

> Coupons (new in 1.3.0): customers may enter a partner coupon. Our server checks it and shows an App Store offer
> code, which the customer redeems in Apple's own offer-code sheet (presentCodeRedemptionSheet). Price, payment and
> confirmation are Apple's. No hidden or cheaper in-app products are sold on iOS. To try it: sign in, open the
> plan screen, tap „Gutscheincode“ under the order button and enter the test coupon below; the yearly plan shows the
> discounted price. Tick the consent and tap „Mit Apple-Code kaufen“: the app shows and copies the offer code, and
> „Weiter zu Apple“ opens Apple's redemption sheet.
> Test coupon for the review: (the code created in production Ops for this review, limit 5; see below).

Wording of this paragraph and of item 7 below updated 2026-12-20 for the plan screen of app 1.7.0 (the link sits
under the order button); app 1.3.0–1.6.x showed „Gutscheincode?“ above the consent.

How the reviewer gets a test coupon: at submission time (not before) create a store coupon in production Ops →
Gutscheine → „Neuer Store-Gutschein“ (tier 25 or 50, limit **5**, no partner, valid until a few weeks after the
review), make sure `promo.store_enabled` is on in production only if the owner decided to switch the feature on for
the review (otherwise leave it off and say in the notes that coupons are not active yet), paste the code into the
notes, and deactivate the coupon after the review. The coupon code never goes into git.

**Used for 1.3.0 (owner decision 2026-12-10): coupons stay off during the review.** Instead of the paragraph above,
item 7 of the notes says: „New in 1.3.0, not active yet: partner coupons. When we switch them on for partner
campaigns, the plan screen shows a „Gutscheincode“ link under the order button; our server checks the coupon and
shows an App Store offer code, which the customer redeems in Apple's own offer-code sheet
(presentCodeRedemptionSheet), so price, payment and confirmation stay Apple's (on Android: Google Play offers). No
other or cheaper products are sold. During this review the feature is switched off on our server, so the link is
not shown; we are happy to switch it on and send a test coupon if you want to see it.“

### Notes and „What's New“ as submitted for 1.7.0 (2026-12-21)

The old notes had grown to 3945 of 4000 characters (with outdated lines on the mobile number). For 1.7.0 they were
replaced by a shorter text in App Store Connect: 1. screen recordings, 2. purpose and audience, 3. login (e-mail only,
optional SMS number, sandbox, „Aufkleber testen“, blocking, account deletion Konto → Datenschutz-Einstellungen →
Konto löschen, language, demo), 4. new in 1.7.0 (design; plan screen with yearly and Lifetime, „Vertrag,
Verlängerung und Widerruf“, AGB/privacy links, „Käufe wiederherstellen“, „Gutscheincode“ via Apple's offer-code
sheet; optional ad measurement: asked once, Google Analytics for Firebase only after „Zustimmen“, no AdSupport, no
IDFA, no user id, not linked, so no tracking and no ATT prompt), 5. external services (adds Google Analytics for
Firebase, only after consent), 6. region. Pay first is off in production, so its paragraph below was not added.

„What's New“ (German):

> • Neues Design: Start, Warnungen, Fahrzeuge und Konto sind übersichtlicher – mit Ihrem Auto und dem nächsten
> Schritt auf einen Blick.
> • Neue Tarifseite: Jahrestarif oder einmal Lifetime, klar nebeneinander.
> • Die Glocke auf der Startseite zeigt, wie viele Warnungen offen sind.
> • Ihr Autofoto wird ganz gezeigt und erst mit „Speichern“ übernommen.
> • Datenschutz: Sie entscheiden, ob wir die Wirkung unserer Werbung messen dürfen – nur mit Ihrer Einwilligung,
> jederzeit änderbar.
> • Viele kleine Verbesserungen und Fehlerbehebungen.

Google Play release notes (the same without the iPhone-only measurement line).

App Privacy published 2026-12-21 as in the table below: Coarse Location (Analytics, not linked), Product
Interaction (Analytics, Developer's Advertising or Marketing, not linked), Device ID (+ Analytics, + Developer's
Advertising or Marketing, linked), Purchase History (+ Analytics, linked); tracking „No“ everywhere.

### Notes addition for version 1.7.0 (pay first)

Add this paragraph to the notes above when 1.7.0 is submitted:

> New sign-up order, switched on by our server (it may be off during the review; then the order is e-mail first as
> before): a new user sees the plan right after the welcome slides and buys it in Apple's purchase sheet. Right
> after the purchase the app asks for an e-mail address and a 6-digit code („Konto sichern“) before it can be used:
> German law (§ 312f BGB) requires the contract confirmation on a durable medium, and the account is needed for the
> core service (alerts reach the owner's account; Guideline 5.1.1(v)). No name, address or phone number is asked. To
> review: buy with a sandbox Apple Account, then enter review@park-shield.de and the review code (no e-mail is
> sent). Existing customers use „Schon Kunde oder Gratiszugang? Anmelden“ on the plan screen; „Käufe
> wiederherstellen“ is on the same screen, under the order button.
> The plan screen (new in 1.7.0) offers the yearly subscription (renews automatically) and a one-time Lifetime
> purchase as two choices with one order button showing the chosen price. Price incl. VAT and term are shown above
> the button; renewal, withdrawal and terms open from „Vertrag, Verlängerung und Widerruf“, and the links to our
> terms (AGB) and privacy policy are under the button.

Internal note (not part of the text for Apple): the review address shares one budget of 5 code requests per hour
between the sign-in and „Konto sichern“. Nobody should run many test sign-ins with `review@park-shield.de` in the
hour before a review. Before submitting, check that the review account has no live contract that would route the
reviewer into the „already a customer“ path instead of the purchase.

### 1.8.0 (2027-01-02): monthly plan and 7-day trial

„What's New“ (German; Google Play the same):

> • 7 Tage kostenlos testen: Neukunden probieren ParkShield in Ruhe aus. Die App zeigt, wann die erste Zahlung
> kommt, und erinnert Sie vorher.
> • Neu: ParkShield auch monatlich für 1,99 €, jederzeit kündbar.
> • Lehnt Google Play oder Ihre Bank eine Karte ab, sagt die App das jetzt klar. (Google Play only)
> • Kleine Verbesserungen und Fehlerbehebungen.

Review notes, in place of item 4 „new in 1.7.0“ (English):

> 4. New in 1.8.0: a monthly auto-renewable subscription (parkshield_monthly, €1.99) next to the yearly one and the
> one-time Lifetime purchase, in the same subscription group. New subscribers get Apple's introductory offer, free for
> the first week. The plan screen shows the trial only when StoreKit says the customer is eligible, with the date and
> amount of the first payment and how to cancel; Lifetime has no trial and says so. During the trial the QR code works,
> and the printed sticker can be ordered after the first payment. To see it: sign in, then Konto → plan, or „Kostenlos
> testen“ on the start screen. In the sandbox the store may return prices in US dollars.

## App Privacy (App Store) — to be confirmed by the lawyer (`LEGAL_REVIEW.md` §7, §8)

Tracking: **No**. Data used to track you: none. Every type below is **linked to the user**, purpose **App
Functionality** only (contract, alerts, shipping the sticker), never advertising or analytics.

**From iOS 1.7.0 (opt-in ad measurement, 2026-12-19, `LEGAL_REVIEW.md` §23):** Google Analytics for Firebase
runs only after „Zustimmen“ (no IDFA, no ATT, no user id, no custom data). Add in App Store Connect before
submitting 1.7.0, checked against Firebase's guidance
(https://firebase.google.com/docs/ios/app-store-data-collection) and Google's
(https://support.google.com/analytics/answer/10285841):

| Data type | Purposes | Linked | Tracking |
| --- | --- | --- | --- |
| Identifiers → Device ID | add **Analytics** and **Developer's Advertising or Marketing** to the existing App Functionality (push token) | yes (because of the push token) | no |
| Usage Data → Product Interaction | Analytics, Developer's Advertising or Marketing (install and app-open events) | no | no |
| Location → Coarse Location | Analytics (country/region Google derives from the IP address) | no | no |
| Purchases → Purchase History | add **Analytics** to the existing App Functionality (Firebase logs App Store purchases by itself) | yes (existing) | no |

Before submitting, compare this list with every event the 1.7.0 TestFlight build sends in Firebase DebugView
(expected: `first_open`, `session_start`, `user_engagement`, `app_update`, `os_update`, `in_app_purchase`,
`notification_*`, plus `ad_consent` only if the fallback is on).

Google Play is unchanged: the Android app links no analytics module.

| Data type | Collected | Notes |
| --- | --- | --- |
| Contact Info → Name | yes (optional) | only for a sticker order (shipping and welcome letter) or „Ihre Angaben“ |
| Contact Info → Email Address | yes | sign-in, contract mails |
| Contact Info → Phone Number | yes (optional) | only with consent, for the one escalation SMS; removable |
| Contact Info → Physical Address | yes (optional) | only for a sticker order (shipping and welcome letter) |
| Purchases → Purchase History | yes | subscription and sticker orders |
| User Content → Other User Content | yes | chat messages and replies with the person at the car |
| Identifiers → Device ID | yes | the push token (FCM) to deliver alerts |
| Location, Health, Financial Info, Contacts, Browsing/Search History, Usage Data, Diagnostics, Sensitive Info | no (until 1.7.0, see above) | no analytics or crash SDK before iOS 1.7.0; Face ID and the car photo stay on the device. The anonymous sign-up step counts (2026-12-18) carry no identifier and are not linked to anyone, so Apple does not count them as collected data |
| User Content → Photos | no (at launch) | alert photos are off (`ALERT_PHOTOS_ENABLED=false`); add it when they go on |

Google Play „Data safety“: the same types; data is encrypted in transit; users can request deletion (in the app:
Konto → Ihre Daten → Datenschutz-Einstellungen → Konto löschen; web: https://park-shield.de/datenschutz-anfrage).

## Age rating (App Store questionnaire)

No violence, sexual content, profanity, drugs, gambling, horror or medical content: all „None“. Unrestricted web
access: No. **Messaging and chat: Yes** (anonymous chat between the person at the car and the owner; moderated by a
word filter, „Absender blockieren“ and „Missbrauch melden“). User-generated content: Yes (the same chat). Expected
result: 12+ (Play: IARC questionnaire with the same answers).

## Screenshots

Apple needs the 6.9" iPhone size (1290 × 2796 from an iPhone 14/15 Pro Max is accepted for that slot); smaller
sizes are scaled from it. Take them on the partner's iPhone 14 Pro Max, light mode, German, the production app with
a demo vehicle („Mein Auto“), no real names, numbers or plates:

1. Start (protected car with the sticker preview)
2. An alert („Licht ist an“) with „Ich komme“ – a real alert from a second phone, not „Aufkleber testen“ (that
   page says „Testmodus“)
3. The scan page in Safari (scan the QR code shown on a second phone with the Pro Max camera, then pick the problem)
4. The live chat (the second phone writes on the scan page)
5. Fahrzeuge with the QR code
6. Optional: the paywall – only with a sandbox account set to Germany, or the prices show in the tester's own
   currency (the partner's Apple ID shows US dollars)

Google Play: at least 2 phone screenshots (the same images work), the 512 × 512 icon
(`apps/mobile/assets/store/play-icon-512.png`) and a 1024 × 500 feature graphic (to be made).

## Google Play (filled 2026-11-30)

- Default listing **German (de-DE)**: name, short description „Auto-Aufkleber mit QR-Code: Sie werden erreicht, ohne
  Ihre Nummer zu zeigen.“, the full description above (Google account instead of Apple account), icon
  `play-icon-512.png`, feature graphic `play-feature-1024x500.png` and five phone screenshots, all rendered by
  `node scripts/play-store-assets.mjs <screenshots…>` (Play wants 9:16, so the iPhone shots are widened to
  1573 × 2796; the widened files stay local, `assets/store/play-screens/` is git-ignored because the shots show a
  real test account and QR code).
- Store settings: App, category **Auto & Vehicles**, contact `contact@park-shield.de`, website
  `https://park-shield.de`, no public phone number.
- App content done: privacy policy, no ads, no advertising ID (`AD_ID` is blocked in `app.config.ts`), not a
  government app, no financial features, no health features.
- Done 2026-11-30: trader status (owner), sign-in details (`review@park-shield.de`, the owner typed the code), target
  audience **18 and over** (paid contracts; not an age lock, the store rating decides who sees the app), content
  rating (IARC, category „All Other App Types“: users interact, block/report, moderated chat, digital purchases →
  **USK ab 0**, PEGI 3, ESRB Everyone, ClassInd 14+), Data safety (8 types collected, none shared, encrypted in
  transit, sign-in „username and other authentication“; Name, E-mail, User IDs, Address, Phone, Purchase history
  required for app functionality + account management (to change after the 2026-12-18 update: Name, Address and
  Phone become optional); Other in-app messages and Device or other IDs optional, app
  functionality; delete-account URL `https://park-shield.de/hilfe/daten-herunterladen-und-konto-loeschen`, the help
  article lists the app steps, the e-mail route and the 8-year invoice retention).
- Photo and video permissions: `READ_MEDIA_*` and `READ_EXTERNAL_STORAGE` are blocked in `app.config.ts` since
  2026-11-30; checked in the production AAB versionCode 10 (EAS build `0b46ebfe`): not in the manifest. The Play
  declaration goes away once that AAB is uploaded to a track.
- Closed testing (2026-11-30): all countries, 51 testers (lists „ParkShield intern“ + „ParkShield Closed Test“),
  release 10 (1.0.0); internal testing replaced by 12 (1.0.0) without gallery permissions. Sent for review on 2026-11-30
  (Publishing overview); then 14 days with ≥ 12 opted-in testers, then production (Germany only).

## App Review reply: Guideline 2.1 Information Needed (2026-11-30)

Apple asked for a screen recording on a physical device plus points 2–6 in the App Review Notes. Paste this into App
Store Connect → App Review Information → Notes (replacing the old notes; keep the review number), attach the
recording link (or upload it in the reply), and resubmit.

### Screen recording (iPhone, latest iOS, production app from TestFlight build 10, German or English UI)

Record with the iOS screen recorder, start on the home screen:

1. Launch ParkShield → onboarding slides → „Registrieren“ with a fresh e-mail address → 6-digit code from the e-mail.
2. Profile: name, address, German mobile number → SMS code.
3. Paywall: show both offers; buy the yearly plan with the **sandbox** Apple ID (Apple's sheet must be visible).
4. Add a vehicle → QR code → „Aufkleber testen“ → on the scan page pick a problem and send → the alert arrives in the
   app → tap „Ich komme“.
5. Open the chat of that alert, write one line; show **„Absender blockieren“** (block = abuse report) on the alert.
6. Sign out → sign in again with the same e-mail and code (login flow).
7. Konto → Ihre Daten → Datenschutz-Einstellungen → **Konto löschen** → confirm (account deletion flow).

Do it with a test address, not the review account, and delete that account at the end (step 7 does it).

### Notes text (English)

> **1. Screen recording:** <link to the recording>
>
> **2. Purpose and audience:** ParkShield is a QR/NFC sticker for the car windscreen. Anyone who sees a problem with a
> parked car (blocked exit, lights on, window open, tow truck) scans the sticker with the phone camera, picks the
> problem on a web page and sends it – no app or account needed for that person. The car owner gets the alert in the
> ParkShield app and answers with one tap („I'm coming“, „In about 30 min“, „I'm not nearby“) or in an anonymous
> chat. Nobody sees the owner's phone number, name or licence plate. Audience: private car owners in Germany (adults;
> the app sells a yearly subscription or a one-time lifetime purchase).
>
> **3. How to use it / login:** Sign in with review@park-shield.de; the 6-digit sign-in code is in the password field
> (no e-mail is sent). If asked for a mobile number, enter <review number> and the same 6-digit code as the SMS code
> (no SMS is sent). Purchases use the sandbox. To test an alert: Fahrzeuge (Vehicles) → add a vehicle → „Aufkleber
> testen“ (Test the decal) opens the scan page of your own sticker; send an alert and it arrives in the app. Reporting
> and blocking: open an alert → „Absender blockieren“ (Block sender). Account deletion: Konto (Account) → Ihre Daten
> (Your data) → Datenschutz-Einstellungen (Privacy settings) → Konto löschen (Delete account). Language: Konto →
> Sprache (German/English).
>
> **4. External services:** Apple In-App Purchase through RevenueCat (subscription and lifetime purchase); Stripe (only
> for the optional printed replacement sticker, a physical good shipped by post); Firebase Cloud Messaging (push
> notifications); Twilio (SMS code to verify the owner's mobile number and one reminder SMS when an alert is not
> answered for 30 minutes); Mailjet (sign-in and contract e-mails). Our own servers are in Germany (Contabo).
>
> **5. Regional differences:** The app is offered in Germany only (App Store availability: Germany). It works the same
> everywhere; sign-up needs a German mobile number because the reminder SMS goes to German numbers.
>
> **6. Regulated industry / third-party material:** Not applicable. ParkShield is not a financial, medical or
> government service and uses no third-party protected content.
